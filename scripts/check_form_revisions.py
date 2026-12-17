"""Compare selected clauses of officially published FSS form versions."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.parse import parse_qs, urlencode, urlsplit

from check_rag_parsing import local_path
from collector import BOARDS, CollectionError, KST, ROOT, decode, fetch, parse_board
from disclosure_revision_review import parse_html, snapshot_lock, words

MANIFEST = ROOT / "research" / "form-revision-sources.json"
BUNDLED_REVIEW = ROOT / "src" / "form-revision-audit.json"
NOTICE_TITLE = re.compile(r"기업공시서식\s*작성기준\s*\(\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\s*시행\s*\)")
CLAUSE = re.compile(r"^\s*제(\d+(?:-\d+)+)조\(([^)]*)\)")
REPEALED_CLAUSE = re.compile(r"^\s*제\d+(?:-\d+)+조\s*삭제(?:\s*<[^>]+>)?\s*$")
CHAPTER = re.compile(r"^\s*(?:제\s*\d+\s*[장절]\s*|부\s*칙\s*$)")
PAGE_NUMBER = re.compile(r"^\s*-\s*\d+\s*-\s*$")
DETAIL_FILE = re.compile(r"getFSSFileUrl\('([a-f0-9]{32})'\s*,\s*'(\d+)\s*'\)")


def official_notice(row):
    title = NOTICE_TITLE.fullmatch(row["title"])
    if title is None:
        return None
    return {"id": row["id"], "title": row["title"], "publishedOn": row["date"],
            "effectiveOn": date(*(int(item) for item in title.groups())).isoformat(), "url": row["url"]}


def form_notice_url(identifier):
    if not re.fullmatch(r"general-[0-9]{1,8}", identifier):
        raise ValueError("form_archive_invalid_notice")
    return "https://dart.fss.or.kr/info/selectGuide.do?seqno=" + identifier.removeprefix("general-")


def parse_archived_notice(identifier, raw):
    url = form_notice_url(identifier)
    document = parse_html(raw)
    title = [node for node in document.xpath('//th[contains(@class,"bg_head")]') if NOTICE_TITLE.fullmatch(words(node))]
    posted = document.xpath('//th[normalize-space(.)="등록일"]/following-sibling::td[1]')
    if len(title)!=1 or len(posted)!=1:
        raise ValueError("form_archive_detail_structure")
    attachments = []
    for link in document.xpath('//a[contains(@onclick,"getFSSFileUrl")]'):
        match = DETAIL_FILE.search(link.get("onclick"))
        if match:
            params = urlencode({"atchFileId":match[1],"fileSn":match[2]})
            attachments.append({"url":"https://www.fss.or.kr/fss/cmmn/file/fileDown.do?"+params})
    if not attachments:
        raise ValueError("form_archive_attachments_missing")
    return {"id":identifier,"title":words(title[0]),"date":words(posted[0]).replace(".","-"),
            "url":url,"attachments":attachments}


def archived_notice(spec, cache: Path, refresh):
    identifier = spec["notice"]
    url = form_notice_url(identifier)
    filename = cache / f"{identifier}-notice.html"
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else filename.read_bytes()
    notice = parse_archived_notice(identifier, raw)
    if refresh:
        filename.write_bytes(raw)
    return notice


def file_proofs(spec, row, cache, refresh):
    urls = {parse_qs(urlsplit(item["url"]).query)["fileSn"][0]: item["url"] for item in row["attachments"]}
    proofs = {}
    for attachment in spec["attachments"]:
        number = attachment["number"]
        url = urls[str(number)]
        path = cache / f"{spec['notice']}-{number}.pdf"
        raw = fetch(url, allowed={"www.fss.or.kr"}) if refresh else path.read_bytes()
        digest = sha256(raw).hexdigest()
        if not raw.startswith(b"%PDF-") or digest != attachment["sha256"]:
            raise ValueError(f"form_attachment_unverified: {spec['notice']} attachment {number}")
        if refresh:
            path.write_bytes(raw)
        proofs[number] = ({"url": url, "sha256": digest}, raw)
    return proofs


def pdf_page_geometry(page, count):
    """Map native line numbers to source rectangles after checking character alignment."""
    native = page.get_text().splitlines()
    spans = [
        ("".join("".join(span["text"].split()) for span in line["spans"]), line["bbox"])
        for block in page.get_text("dict", flags=0)["blocks"] if block["type"] == 0
        for line in block["lines"]
    ]
    compact = ["".join(line.split()) for line in native]
    positions = {}
    if "".join(compact) == "".join(text for text, _ in spans):
        geometry = []
        offset = 0
        for text, box in spans:
            if text:
                geometry.append((offset, offset + len(text), [round(value, 3) for value in box]))
                offset += len(text)
        offset = 0
        for index, text in enumerate(compact, 1):
            end = offset + len(text)
            if text:
                positions[index] = [box for start, stop, box in geometry if start < end and stop > offset]
            offset = end
    return {"pageCount": count, "width": page.cropbox.width, "height": page.cropbox.height}, positions


def document_lines(pdf):
    import pymupdf

    lines = []
    with pymupdf.open(stream=pdf, filetype="pdf") as document:
        for index, page in enumerate(document, 1):
            _, positions = pdf_page_geometry(page, len(document))
            page_lines = [(index, number, line) for number, line in enumerate(page.get_text().splitlines(), 1)
                          if line.strip() and not PAGE_NUMBER.fullmatch(line)]
            if any(not positions.get(number) for _, number, _ in page_lines):
                raise ValueError(f"form_page_geometry_unverified: {index}")
            # FSS fills the prose and gray writing-guide boxes in separate drawing passes.
            # Keep the original line numbers for citations while reading each page from the top.
            ranges = sorted(page_lines, key=lambda row: (round(positions[row[1]][0][1]), row[1]))
            lines.extend(ranges)
    return lines


def clause_lines(pdf, wanted, *, lines=None):
    if lines is None:
        lines = document_lines(pdf)
    headings = [(index, match) for index, (_, _, line) in enumerate(lines) if (match := CLAUSE.match(line))]
    boundaries = sorted([index for index, _ in headings] + [index for index, (_, _, line) in enumerate(lines)
                        if CHAPTER.match(line) or REPEALED_CLAUSE.match(line)])
    sections = {}
    for index, match in headings:
        code, title = match.groups()
        if code not in wanted:
            continue
        if code in sections:
            raise ValueError(f"form_clause_heading_duplicated: {code}")
        end = next((boundary for boundary in boundaries if boundary > index), len(lines))
        article = lines[index:end]
        if len(article) < 2:
            raise ValueError(f"form_clause_empty: {code}")
        sections[code] = title, article
    if set(sections) != set(wanted):
        raise ValueError(f"form_clause_set_missing: {sorted(set(wanted) - set(sections))}")
    return sections


def clause_proofs(pdf, wanted, *, lines=None, introduced=()):
    sections = {}
    for code, (title, article) in clause_lines(pdf, wanted, lines=lines).items():
        # PDF line wrapping and folio numbering can change without an amendment.
        normalized = "".join("".join(line.split()) for _, _, line in article)
        if len(normalized) < (45 if code in introduced else 100):
            raise ValueError(f"form_clause_empty: {code}")
        sections[code] = {"title": title, "page": article[0][0], "endPage": article[-1][0],
                          "textSha256": sha256(normalized.encode()).hexdigest()}
    return sections


def printed_headings(lines):
    headings = {}
    for page, number, line in lines:
        match = CLAUSE.match(line)
        if match:
            code,title = match.groups()
            if code in headings:
                raise ValueError(f"form_body_heading_duplicated: {code}")
            headings[code] = {"title":title,"page":page,"line":number}
    return headings


def build_review(manifest, rows, cache, refresh, cutoff):
    versions, previous = [], None
    sources = {row["id"]: row for row in rows}
    selected = [spec for spec in manifest["versions"] if spec["publishedOn"] <= cutoff]
    reviewed = set(manifest["sections"])
    earlier_headings = set()
    for spec in selected:
        row = sources.get(spec["notice"]) or archived_notice(spec,cache,refresh)
        notice = official_notice(row)
        if not notice or any(notice[key] != spec[key] for key in ("publishedOn", "effectiveOn")):
            raise ValueError(f"form_notice_mismatch: {spec['notice']}")
        files = file_proofs(spec, row, cache, refresh)
        introduced = spec.get("introduced",{})
        extras = spec.get("verifiedExtras",{})
        if set(introduced) & earlier_headings:
            raise ValueError(f"form_introduction_found_in_prior_edition: {spec['notice']}")
        reviewed.update(introduced)
        lines = document_lines(files[4][1])
        headings = printed_headings(lines)
        if len(headings) != spec["headingCount"]:
            raise ValueError(f"form_body_heading_count_changed: {spec['notice']}")
        earlier_headings.update(headings)
        sections = clause_proofs(files[4][1], reviewed | set(extras), lines=lines,
                                 introduced=reviewed-set(manifest["sections"]))
        if any(sections[code]["textSha256"] != proof for code,proof in {**introduced, **extras}.items()):
            raise ValueError(f"form_reviewed_clause_digest_mismatch: {spec['notice']}")
        changed = {code for code, proof in sections.items() if previous and code in previous and proof["textSha256"] != previous[code]["textSha256"]}
        if changed != set(spec["changed"]):
            raise ValueError(f"form_clause_diff_requires_review: {spec['notice']} {sorted(changed)}")
        versions.append({**notice, "topic": spec["topic"],
                         "files": {"summary": files[1][0], "redline": files[3][0], "text": files[4][0]},
                         "headings": headings,
                         "sections": {code: {**proof, "change": "introduced" if code in introduced else
                                               "changed" if code in changed else
                                               "same" if previous and code in previous else "baseline"}
                                      for code, proof in sections.items()}})
        previous = sections
    known = {spec["notice"] for spec in manifest["versions"]}
    first = manifest["versions"][0]["publishedOn"]
    pending = sorted((notice for row in rows if row["id"] not in known and first <= row["date"] <= cutoff
                      if (notice := official_notice(row))), key=lambda notice: notice["publishedOn"])
    return {"checkedThrough": cutoff, "versions": versions, "pending": pending}


def publish(snapshot, target: Path):
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=target.parent, delete=False) as temp:
        pending = Path(temp.name)
        json.dump(snapshot, temp, ensure_ascii=False, indent=2)
        temp.write("\n")
    try:
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)


def refresh_review(cache, target, through, refresh):
    listing = cache / "general.html"
    cutoff = through.isoformat()
    with snapshot_lock(target):
        path = target if target.is_file() else BUNDLED_REVIEW
        previous = json.loads(path.read_text(encoding="utf-8"))
        prior_failure = previous.get("lastFailure", {})
        try:
            raw = fetch(BOARDS["general"][1], allowed={"dart.fss.or.kr"}) if refresh else listing.read_bytes()
            rows = parse_board(decode(raw), "general")
            manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
            checked = build_review(manifest,rows,cache,refresh,cutoff)
        except (CollectionError, KeyError, ValueError) as error:
            if refresh:
                if cutoff >= max(previous["checkedThrough"],prior_failure.get("requestedThrough", "")):
                    failure = {"requestedThrough":cutoff, "attemptedAt":datetime.now(KST).isoformat(timespec="seconds"),
                               "reason":"source_unavailable" if str(error) == "official_source_unavailable" else "verification_failed"}
                    publish({**previous,"lastFailure":failure},target)
            raise
        if target.is_file() and cutoff < previous["checkedThrough"]:
            return previous
        if prior_failure.get("requestedThrough", "") > cutoff:
            checked["lastFailure"] = prior_failure
        if refresh:
            listing.write_bytes(raw)
            checked["checkedAt"] = datetime.now(KST).isoformat(timespec="seconds")
        elif previous.get("checkedThrough") == cutoff and previous.get("checkedAt"):
            checked["checkedAt"] = previous["checkedAt"]
        publish(checked,target)
    return checked


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    if args.through > datetime.now(KST).date():
        parser.error("--through must be a past or current date in Korea")
    args.cache.mkdir(parents=True, exist_ok=True)
    try:
        checked = refresh_review(args.cache,args.output,args.through,args.refresh)
    except (CollectionError, KeyError, OSError, ValueError) as error:
        parser.exit(1,f"FSS form review could not be refreshed: {error}\n")
    print(f"Verified {len(checked['versions'])} FSS publications; {len(checked['pending'])} pending document reviews")


if __name__ == "__main__":
    main()
