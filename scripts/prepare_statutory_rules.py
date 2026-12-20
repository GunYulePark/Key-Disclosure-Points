"""Index verified national-law articles and clauses without storing raw HTML in Git."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import quote, urlencode

from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import CollectionError, KST, ROOT, fetch
from disclosure_chunks import Fragment, origin_id
from disclosure_revision_review import parse_html, words

SOURCE = ROOT / "research" / "statutory-search-sources.json"
AUTHORITY = "https://www.law.go.kr/LSW/"
HOSTS = {"www.law.go.kr", "law.go.kr"}
HEADING = re.compile(r"^제(?P<main>\d+(?:-\d+)*)조(?:의(?P<add>\d+))?\((?P<title>[^)]+)\)$")
UPPER_ITEM = re.compile(r"^([①-⑳㉑-㉟㊱-㊿])")
ITEM = re.compile(r"^(\d+(?:의\d+)?)\.\s")
SUBITEM = re.compile(r"^([가-하])\.\s")
LABEL = re.compile(r"\[시행 (\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\]\s*"
                   r"\[[^,\]]*제([\d-]+)호,\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.")


def source_body(family, edition):
    if family["format"] == "administrative":
        params = {"admRulSeq": edition["sequence"], "chrClsCd": "010202", "joTpYn": "Y", "languageType": "KO"}
        return AUTHORITY + "admRulLsInfoR.do?" + urlencode(params)
    if family["format"] == "amendment":
        params = {"lsiSeq":edition["sequence"],"chrClsCd":"010202","efYd":edition["effectiveOn"].replace("-",""),
                  "lsRvsGubun":"Doc"}
        return AUTHORITY + "lsRvsDocInfoR.do?" + urlencode(params)
    params = {"lsiSeq": edition["sequence"], "chrClsCd": "010202",
              "efYd": edition["effectiveOn"].replace("-", ""), "ancYnChk": "0", "urlMode": "lsInfoP"}
    return AUTHORITY + "lsInfoR.do?" + urlencode(params)


def heading_dates(source):
    root = parse_html(source)
    controls = root.xpath("//button[@data-id='history' or @data-id='history1']")
    if controls:
        heading = words(controls[0])
        title = heading.split("[시행", 1)[0].strip()
    else:
        nodes = root.xpath("//h2")
        if not nodes:
            raise ValueError("law_edition_heading_missing")
        title = words(nodes[0]).split(" ( 약칭:", 1)[0]
        heading = words(nodes[0].getparent())
    match = LABEL.search(heading)
    if not match:
        raise ValueError("law_edition_heading_missing")
    yyyy, mm, dd, number, year, month, day = match.groups()
    effective = date(int(yyyy), int(mm), int(dd)).isoformat()
    published = date(int(year), int(month), int(day)).isoformat()
    return title, number, published, effective


def article_nodes(root):
    articles = {}
    for node in root.xpath("//div[@class='lawcon']/p[1]//label"):
        title = words(node)
        match = HEADING.fullmatch(title)
        if not match:
            continue
        code = match["main"] + ("의" + match["add"] if match["add"] else "")
        holder = node.xpath("ancestor::div[@class='lawcon'][1]")[0]
        paragraphs = [row for row in holder.xpath("./p") if words(row)]
        if code in articles or not paragraphs:
            raise ValueError(f"law_article_duplicate_or_empty: {code}")
        articles[code] = title, paragraphs
    return articles


def article_digest(paragraphs):
    return sha256("\n".join(words(node) for node in paragraphs).encode()).hexdigest()


def addendum_paragraphs(root, number):
    matches = root.xpath('//li[br and contains(., $marker)]', marker=f"⊙법률 제{number}호")
    if len(matches) != 1:
        raise ValueError("commercial_amendment_document_ambiguous")
    parent = matches[0]
    annex = False
    key = None
    articles = {}
    for node in parent.xpath("./br"):
        text = " ".join((node.tail or "").split())
        if text == "부칙":
            annex = True
            continue
        if not annex or not text:
            continue
        heading = re.match(r"^(제(\d+)조\([^)]*\))",text)
        if heading:
            key = heading[2]
            if key in articles:
                raise ValueError(f"commercial_addendum_article_duplicate: {key}")
            articles[key] = (heading[1],[])
        if key:
            articles[key][1].append((text,root.getroottree().getpath(node)))
    return articles


def build_edition(family, edition, raw):
    identity = heading_dates(raw)
    if identity != (family.get("originTitle",family["title"]), edition["number"], edition["publishedOn"], edition["effectiveOn"]):
        raise ValueError(f"law_edition_mismatch: {family['id']} {edition['number']}")
    root = parse_html(raw)
    source = source_body(family, edition)
    file_digest = sha256(raw).hexdigest()
    if family["format"] == "amendment":
        articles = addendum_paragraphs(root, edition["number"])
    else:
        articles = {code:(title,[(words(node),root.getroottree().getpath(node)) for node in paragraphs])
                    for code,(title,paragraphs) in article_nodes(root).items()}
        for code, title in edition.get("addenda", {}).items():
            rows = [node for node in root.xpath("//div[@id='arDivArea']/div[@class='pgroup']/p")
                    if words(node).startswith(title)]
            if len(rows) != 1 or code in articles:
                raise ValueError(f"law_addendum_locator_ambiguous: {edition['number']} {code}")
            articles[code] = title, [(words(rows[0]), root.getroottree().getpath(rows[0]))]
    positions = {}
    chunks = []
    full_text = words(root)
    for code in family["articles"]:
        expected = edition["articleDigests"][code]
        result = articles.get(code)
        if not result:
            if expected is not None:
                raise ValueError(f"law_article_missing: {edition['number']} {code}")
            continue
        title, paragraphs = result
        article_hash = sha256("\n".join(text for text,_ in paragraphs).encode()).hexdigest()
        if article_hash != expected:
            raise ValueError(f"law_article_changed: {edition['number']} {code}")
        # An appendix can cite the same heading. Use the article's own opening words in that case.
        anchor_text = title if full_text.count(title) == 1 else paragraphs[0][0][:110].rsplit(" ", 1)[0]
        if not anchor_text.startswith(title) or full_text.count(anchor_text) != 1:
            raise ValueError(f"law_article_anchor_ambiguous: {edition['number']} {code}")
        article_url = source + "#:~:text=" + quote(anchor_text, safe="").replace("-", "%2D")
        positions[code] = {"title": title, "digest": article_hash,
                           "xpath": paragraphs[0][1], "url": article_url}
        paragraph = item = subitem = None
        for number,(excerpt,location) in enumerate(paragraphs):
            if not excerpt or len(excerpt) > 1600:
                raise ValueError(f"law_paragraph_size: {edition['number']} {code}")
            body = excerpt[len(title):].lstrip() if number==0 and excerpt.startswith(title) else excerpt
            if marker := UPPER_ITEM.match(body):
                paragraph = int(unicodedata.numeric(marker[1]))
                item = subitem = None
            elif marker := ITEM.match(body):
                item = marker[1]
                subitem = None
            elif marker := SUBITEM.match(body):
                subitem = marker[1]
            first = excerpt[:70].rsplit(" ", 1)[0]
            unique = len(first) >= 15 and full_text.count(first) == 1
            anchor = source + "#:~:text=" + quote(first, safe="").replace("-", "%2D") if unique else article_url
            place = Fragment(location, 0, len(excerpt))
            chunks.append({"id": origin_id(source, file_digest, place), "familyId": family["id"],
                           "documentId": edition["id"], "publishedOn": edition["publishedOn"], "effectiveOn": edition["effectiveOn"],
                           "article": code, "paragraph": paragraph, "articleDigest": article_hash, "sha256": file_digest,
                           **({"item":item} if item else {}),**({"subitem":subitem} if subitem else {}),
                           "title": edition.get("title",family["title"]) + " · " + title, "text": excerpt, "xpath": location, "url": anchor,
                           "locationLevel": "paragraph" if unique else "article"})
    return {"id": edition["id"], "familyId": family["id"], "number": edition["number"],
            "publishedOn": edition["publishedOn"], "effectiveOn": edition["effectiveOn"], "sha256": file_digest,
            **({"availableOn":edition["availableOn"]} if "availableOn" in edition else {}),
            "noticeUrl": edition.get("noticeUrl", source), "bodyUrl": source, "articles": positions}, chunks


def build_corpus(spec, cache: Path, through):
    editions = []
    chunks = []
    pending = []
    tasks = []
    cache.mkdir(parents=True, exist_ok=True)
    for family in spec["families"]:
        current = fetch(family["currentUrl"], allowed=HOSTS)
        identity = heading_dates(current)
        declared = [item for item in family["editions"] if item.get("availableOn",item["publishedOn"]) <= through]
        official_title = family.get("originTitle",family["title"])
        active = next((item for item in declared if (official_title, item["number"], item["publishedOn"], item["effectiveOn"]) == identity), None)
        if identity[2] <= through and not active:
            if identity[0] != official_title:
                raise ValueError(f"law_family_identity_changed: {family['id']}")
            pending.append({"familyId": family["id"], "number": identity[1], "publishedOn": identity[2],
                            "effectiveOn": identity[3], "url": family["currentUrl"]})
        tasks.extend((family, item) for item in declared)

    def restore(job):
        family, edition = job
        raw = fetch(source_body(family, edition), allowed=HOSTS)
        result = build_edition(family, edition, raw)
        (cache / (edition["id"] + ".html")).write_bytes(raw)
        return result

    with ThreadPoolExecutor(max_workers=3) as workers:
        for edition, excerpts in workers.map(restore, tasks):
            editions.append(edition)
            chunks.extend(excerpts)
    if not chunks or len({item["id"] for item in chunks}) != len(chunks):
        raise ValueError("law_index_empty_or_duplicate")
    return {"schemaVersion": 1, "kind": "public-statutory-articles", "checkedThrough": through,
            "editions": editions, "pending": pending, "chunks": chunks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=local_path, required=True)
    parser.add_argument("--output", type=local_path, required=True)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    args = parser.parse_args()
    if args.through > datetime.now(KST).date():
        parser.error("--through must be a past or current date in Korea")
    status = args.output.parent / "source-status.json"
    through = args.through.isoformat()
    occurrence = datetime.now(KST).isoformat(timespec="seconds")
    spec = json.loads(SOURCE.read_text(encoding="utf-8"))
    try:
        data = build_corpus(spec, args.cache, through)
    except (CollectionError, OSError, ValueError, RuntimeError) as error:
        publish({"state": "failed", "requestedThrough": through, "attemptedAt": occurrence}, status)
        parser.exit(1, f"Statutory source check did not complete: {error}\n")
    publish(data, args.output)
    publish({"state": "verified", "checkedThrough": through, "checkedAt": datetime.now(KST).isoformat(timespec="seconds"),
             "pending": data["pending"]}, status)
    print(f"{len(data['editions'])} statute editions, {len(data['chunks'])} paragraph excerpts, {len(data['pending'])} pending editions")


if __name__ == "__main__":
    main()
