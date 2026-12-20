"""Verify the KRX legal portal's current disclosure rules and preserve clause coordinates."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
from http.cookiejar import CookieJar
import json
from pathlib import Path
from itertools import groupby
import re
import unicodedata
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, Request, build_opener

from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import CollectionError, KST, ROOT, Redirect, validate_url
from disclosure_chunks import Fragment, origin_id
from disclosure_revision_review import parse_html, words

BASE = "https://rule.krx.co.kr"
HOST = {"rule.krx.co.kr"}
HOME = "/out/index.do"
MAIN = "/out/regulation/regulationMain.do"
LIST = "/out/regulation/regulationList.do"
RESULTS = "/web/regulation/regulationListData.do"
VIEW = "/out/regulation/regulationView.do"
SPEC = ROOT / "research" / "krx-disclosure-rule-sources.json"
HEAD = re.compile(r"^제(\d+)(?:조의(\d+)|조)\(")
PARAGRAPH = re.compile(r"^([①-⑳㉑-㉟㊱-㊿])")
ITEM = re.compile(r"^(\d+(?:의\d+)?)\.\s")
SUBITEM = re.compile(r"^([가-하])\.\s")
SUBSECTION = re.compile(r"^\((\d+(?:의\d+)?)\)")
HWP = bytes.fromhex("d0cf11e0a1b11ae1")


class LegalPortal:
    def __init__(self):
        self.opener = build_opener(Redirect(HOST), HTTPCookieProcessor(CookieJar()))

    def fetch(self, path, fields=None, referer=HOME):
        url = validate_url(BASE + path, HOST)
        headers = {"User-Agent": "Mozilla/5.0 (DisclosureDesk public rule verification)", "Referer": BASE + referer}
        if fields is not None:
            headers.update(Origin=BASE, **{"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
        if path.endswith("Data.do") or path == "/web/regulation/downloadRuleFile.do":
            headers["X-Requested-With"] = "XMLHttpRequest"
        request = Request(url, data=urlencode(fields).encode() if fields is not None else None, headers=headers)
        with self.opener.open(request, timeout=18) as response:
            validate_url(response.url, HOST)
            raw = response.read(4 * 1024 * 1024 + 1)
        if len(raw) > 4 * 1024 * 1024:
            raise CollectionError("krx_rule_response_too_large")
        return raw

    def listing(self, title="유가증권시장 공시규정"):
        main = self.fetch(MAIN, {"_csrf": csrf(self.fetch(HOME)), "Menucd": "BYLAW", "index": "law_rule",
                                 "gbn": "out", "mtype": "recent", "smType": "recent"})
        listing = self.fetch(LIST, {"_csrf": csrf(main), "Menucd": "BYLAW", "gbn2": "out",
                                    "gbnid": "0", "mtype": "recent"}, MAIN)
        data = json.loads(self.fetch(RESULTS, {"_csrf": csrf(listing), "Menucd": "BYLAW", "webgbn": "OUT",
            "Schtxt": title, "stitle": "Y", "scontent": "N", "start": 0, "limit": 100,
            "mtype": "recent", "gbnid": "0", "gbn2": "out", "stit": "규정"}, LIST))
        rows = data["result"]
        if len(rows) != int(data["total"]):
            raise ValueError("krx_rule_listing_incomplete")
        return listing, rows

    def source(self, listing, row, *, exact=False):
        view = self.fetch(VIEW, {"_csrf": csrf(listing), "bookid": row["BOOKID"], "noformyn": row["NOFORMYN"],
                                 "gbnid": "0", "mtype": "recent", "Menucd": "BYLAW", "searchForm": "",
                                 **({"oldyn": "N"} if exact else {})}, LIST)
        book = str(row["BOOKID"])
        if parse_html(view).xpath('string(//input[@id="BOOKID"]/@value)') != book:
            raise ValueError("krx_rule_wrong_view")
        history = row.get("STATEHISTORYID")
        if history is None:
            observed = set(re.findall(r'obj\.put\("statehistoryid","(\d+)"\)', view.decode("utf-8")))
            if len(observed) != 1:
                raise ValueError("krx_rule_history_file_unverified")
            history, = observed
        files = json.loads(self.fetch("/web/regulation/downloadRuleFile.do", {"_csrf": csrf(view), "bookid": book,
            "statehistoryid": history, "filecd": "JUN"}, VIEW))["fileMap"]
        if any(not re.fullmatch(r"\d+\.hwp", files.get(field,"")) for field in ("SERVERFILE","PCFILENAME")):
            raise ValueError("krx_rule_file_type_unknown")
        token = json.loads(self.fetch("/login/getData.do", {"_csrf": csrf(view)}, VIEW))["data"]["_csrf"]
        if not isinstance(token,str) or len(token) > 100:
            raise ValueError("krx_download_session_unavailable")
        raw = self.fetch("/Download.do", {"Serverfile": files["SERVERFILE"], "Pcfilename": files["PCFILENAME"],
                                        "folder": "ATTACH", "_csrf": token}, VIEW)
        return view,raw


def csrf(page):
    token = parse_html(page).xpath('string((//input[@name="_csrf"])[1]/@value)')
    if not token or len(token) > 100:
        raise ValueError("krx_rule_session_unavailable")
    return token


def krx_date(value):
    parts = [int(item) for item in re.findall(r"\d+", value)]
    return date(*parts).isoformat()


def article_lines(node):
    lines = [[]]

    def append(part):
        if part.text:
            lines[-1].append(part.text)
        for child in part:
            if child.tag == "br":
                lines.append([])
            elif child.tag not in ("script","style") and isinstance(child.tag,str):
                append(child)
            if child.tail:
                lines[-1].append(child.tail)
    append(node)
    return [" ".join("".join(line).split()) for line in lines if "".join(line).strip()]


def build_edition(view, raw, expected):
    original = sha256(raw).hexdigest()
    if not raw.startswith(HWP) or original != expected["sha256"]:
        raise ValueError("krx_rule_original_changed")
    document = parse_html(view)
    chunks = []
    proofs = {}
    for code, proof in expected["articles"].items():
        match = document.xpath('//*[@id=$node]/div[@class="Mjo"][a[@name=$anchor]]', node=proof["node"], anchor=proof["anchor"])
        if len(match)!=1:
            raise ValueError(f"krx_rule_article_location_changed: {code}")
        node = match[0]
        label = words(node.find("a"))
        head = HEAD.match(label)
        if not head or head[1]+("의"+head[2] if head[2] else "") != code or node.xpath(".//table"):
            raise ValueError(f"krx_rule_article_structure_changed: {code}")
        lines = article_lines(node)
        article_hash = sha256("\n".join(lines).encode()).hexdigest()
        if article_hash != proof["digest"]:
            raise ValueError(f"krx_rule_article_text_changed: {code}")
        xpath = document.getroottree().getpath(node)
        proofs[code] = {"title":label, "digest":article_hash,"anchor":proof["anchor"],"xpath":xpath}
        paragraph = item = subitem = section = None
        for number,line in enumerate(lines,1):
            body = line[len(label):].lstrip() if number==1 and line.startswith(label) else line
            if found := PARAGRAPH.match(body):
                paragraph = int(unicodedata.numeric(found[1]))
                item = subitem = section = None
            elif found := ITEM.match(body):
                item,subitem,section = found[1],None,None
            elif found := SUBITEM.match(body):
                subitem,section = found[1],None
            elif found := SUBSECTION.match(body):
                section = found[1]
            if len(line)>1200:
                raise ValueError(f"krx_rule_original_line_too_long: {code}")
            coords = " · ".join(filter(None,[f"제{paragraph}항" if paragraph else "",f"제{item}호" if item else "",
                                            f"{subitem}목" if subitem else "",f"({section})" if section else ""]))
            source = f"{BASE}{HOME}#book-{expected['book']}-{proof['anchor']}"
            identifier = origin_id(source,original,Fragment(f"{xpath}/line[{number}]",0,len(line)))
            chunks.append({"id":identifier,"documentId":expected["id"],"publishedOn":expected["publishedOn"],
                "effectiveOn":expected["effectiveOn"],"article":code,"line":number,"xpath":xpath,
                "title":expected["title"]+" · "+label,"retrievalContext":coords,
                "paragraph":paragraph,"item":item,"subitem":subitem,"section":section,"text":line,"sha256":original})
    edition = {key:expected[key] for key in ("id","book","title","number","publishedOn","effectiveOn","sha256")}
    return {**edition,"articles":proofs},chunks


def audit(portal, now, specs, cache):
    editions = []
    chunks = []
    pending = []
    catalogs = {}
    cache.mkdir(parents=True, exist_ok=True)
    family = lambda edition: edition.get("familyId", edition["id"])
    for family_id, group in groupby(sorted(specs, key=family), key=family):
        known_editions = sorted(group, key=lambda edition: edition["publishedOn"])
        spec = known_editions[-1]
        title = spec.get("searchTitle", "유가증권시장 공시규정")
        if title not in catalogs:
            catalogs[title] = portal.listing(title)
        listing, rows = catalogs[title]
        matches = [row for row in rows if row.get("TITLE")==spec["title"] and str(row.get("OBOOKID"))==spec["catalog"]]
        if len(matches)!=1:
            raise ValueError(f"krx_rule_catalog_identity: {spec['id']}")
        row = matches[0]
        published = krx_date(row["PROMULDT"])
        effective = krx_date(row["STARTDT"])
        identity = (str(row["BOOKID"]),str(row["PROMULNO"]),published,effective,row["STATECD"])
        known = (spec["book"],spec["number"],spec["publishedOn"],spec["effectiveOn"],"5000")
        if identity != known:
            pending.append({"id":family_id,"book":identity[0],"number":identity[1],"publishedOn":published,"effectiveOn":effective})
            continue
        if published > now:
            continue
        view,raw = portal.source(listing,row,exact=len(known_editions)>1)
        historical = parse_html(view).xpath('//div[contains(@class, "lv_contents")]/div[@onclick]')
        for expected in known_editions:
            source, original = view, raw
            if expected != spec:
                older = [node for node in historical if
                         re.search(rf"goRegulationView\('{expected['book']}','[NY]'\)", node.get("onclick","")) and
                         f"제{expected['number']}호" in words(node) and
                         datetime.strptime(expected["effectiveOn"], "%Y-%m-%d").strftime("%Y. %m. %d.") in words(node)]
                if len(older)!=1:
                    raise ValueError("krx_rule_history_edition_unverified")
                noform = re.search(r"goRegulationView\('\d+','([NY])'\)", older[0].get("onclick"))[1]
                source, original = portal.source(listing,{"BOOKID":expected["book"],"NOFORMYN":noform},exact=True)
            edition, excerpts = build_edition(source,original,expected)
            (cache/(expected["book"]+".hwp")).write_bytes(original)
            editions.append(edition)
            chunks.extend(excerpts)
    return {"schemaVersion":1,"kind":"krx-disclosure-rules","checkedThrough":now,
            "editions":editions,"chunks":chunks,"pending":pending}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=local_path,required=True)
    parser.add_argument("--output",type=local_path,required=True)
    args = parser.parse_args()
    today = datetime.now(KST).date().isoformat()
    spec = json.loads(SPEC.read_text(encoding="utf-8"))
    status = args.output.parent/"source-status.json"
    try:
        corpus = audit(LegalPortal(),today,spec["editions"],args.cache)
    except (CollectionError,URLError,OSError,RuntimeError,TypeError,ValueError,KeyError) as error:
        publish({"state":"failed","requestedThrough":today,"attemptedAt":datetime.now(KST).isoformat(timespec="seconds")},status)
        parser.exit(1,f"KRX legal portal check did not complete: {error}\n")
    publish({"state":"verified","checkedThrough":today,"checkedAt":datetime.now(KST).isoformat(timespec="seconds"),
             "pending":corpus["pending"]},status)
    if corpus["pending"]:
        print(f"New KRX editions wait for review: {len(corpus['pending'])}")
        return
    publish(corpus,args.output)
    print(f"{len(corpus['editions'])} KRX originals with {len(corpus['chunks'])} verified HTML excerpts")


if __name__ == "__main__":
    main()
