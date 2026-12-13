"""Recheck published Kyongbo notice excerpts at the registered HTML locations."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from urllib.parse import parse_qs, urlsplit

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, fetch, write_json
from disclosure_revision_review import parse_html, words
from prepare_public_event_evidence import text_fragment


PUBLISHERS = {
    "건강보험심사평가원": "www.hira.or.kr",
    "대한병원협회": "www.kha.or.kr",
    "대한약사회": "kpanet.or.kr",
}
NOTICE_IDS = {
    "건강보험심사평가원": ("hira","brdBltNo"),
    "대한병원협회": ("kha","articleNo"),
    "대한약사회": ("kpa","boardSeq"),
}


def verify_notice(notice, raw):
    root = parse_html(raw)
    blocks = source_blocks(root)
    title, = root.xpath(notice["titleXPath"])
    date, = root.xpath(notice["dateXPath"])
    record = [canonical(words(title)), canonical(words(date))]
    passages = {}
    if canonical(notice["title"]) != record[0] or notice["date"] not in record[1] or "경보제약" not in record[0]:
        raise ValueError(f"court_notice_identity_changed: {notice['id']}")
    for row in notice["rows"]:
        node, = root.xpath(row["xpath"])
        passage = words(node)
        record.append(canonical(passage))
        fragment = text_fragment({"anchor": [row["anchor"]]})
        if canonical(row["excerpt"]) not in record[-1] or locator_state(root, blocks, (row["xpath"],), fragment[1:])["state"] != "matched":
            raise ValueError(f"court_notice_original_location_unverified: {row['key']}")
        if row.get("passageSha256") and sha256(passage.encode("utf-8")).hexdigest() != row["passageSha256"]:
            raise ValueError("court_notice_passage_changed")
        passages[row["key"]] = passage
    if sha256("\n".join(record).encode()).hexdigest() != notice["contentSha256"]:
        raise ValueError(f"court_notice_content_changed: {notice['id']}")
    return passages


def verify_company_evidence(cache, refresh):
    status = json.loads((ROOT / "src/kyongbo-suspension-status.json").read_text(encoding="utf-8"))
    direct = status["correction"]["filings"]["kb"]
    claims = {
        "service": {**direct,"excerpt":status["serviceExcerpt"]},
        "permitCount": {**status["permitCount"],"receipt":direct["receipt"]},
        **{f"comparison:{row['issuer']}": {**row["source"],"receipt":row["receipt"]} for row in status["courtComparison"]},
    }
    documents = {}
    passages = {}
    for field, claim in claims.items():
        parsed = urlsplit(claim["url"])
        if parsed.scheme != "https" or parsed.netloc != "dart.fss.or.kr" or parsed.path != "/report/viewer.do" or \
                parse_qs(parsed.query).get("rcpNo") != [claim["receipt"]]:
            raise ValueError("court_company_filing_address_unverified")
        url = claim["url"].split("#",1)[0]
        if url not in documents:
            path = cache / (claim["sha256"] + ".html")
            raw = fetch(url,allowed={"dart.fss.or.kr"}) if refresh or not path.is_file() else path.read_bytes()
            if sha256(raw).hexdigest() != claim["sha256"]:
                raise ValueError("court_company_filing_changed")
            root = parse_html(raw)
            documents[url] = root,source_blocks(root)
            if refresh or not path.is_file():
                path.write_bytes(raw)
        root, blocks = documents[url]
        row, = root.xpath(claim["xpath"])
        passage = words(row)
        required = [canonical(segment) for segment in claim["excerpt"].split(" | ")]
        if any(segment not in canonical(passage) for segment in required) or locator_state(
                root,blocks,(claim["xpath"],),parsed.fragment)["state"] != "matched":
            raise ValueError("court_company_filing_position_unverified: " + field)
        expected = status.get("courtPassageSha256",{}).get(field)
        if expected and sha256(passage.encode("utf-8")).hexdigest() != expected:
            raise ValueError("court_company_passage_changed")
        passages[field] = passage
    return passages


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--output", type=local_path)
    args = parser.parse_args()
    spec = json.loads((ROOT / "src/kyongbo-court-notices.json").read_text(encoding="utf-8"))
    if spec["schemaVersion"] != 1 or spec["company"] != "kb":
        raise ValueError("court_notice_schema_invalid")
    args.cache.mkdir(parents=True, exist_ok=True)
    total = 0
    passages = {}
    for notice in spec["notices"]:
        host = PUBLISHERS[notice["publisher"]]
        address = urlsplit(notice["url"])
        if address.scheme != "https" or host != address.netloc or address.fragment or "/" in notice["id"] or "\\" in notice["id"]:
            raise ValueError("court_notice_source_invalid")
        short, key = NOTICE_IDS[notice["publisher"]]
        number, = parse_qs(address.query).get(key,[])
        document_id = f"{short}:{number}"
        if not number.isdecimal() or notice.get("documentId",document_id) != document_id:
            raise ValueError("court_notice_document_id_unverified")
        local = args.cache / (notice["id"] + ".html")
        download = args.refresh or not local.exists()
        raw = fetch(notice["url"], allowed={host}) if download else local.read_bytes()
        for field, text in verify_notice(notice, raw).items():
            passages[f"{document_id}:{field}"] = text
        if download:
            local.write_bytes(raw)
        total += len(notice["rows"])
    if args.output:
        files = verify_company_evidence(args.cache,args.refresh)
        write_json(args.output,{"schemaVersion":1,"notices":passages,"filings":files})
        print(f"Verified {len(files)} company filing locations linked to the notices")
    print(f"Verified {len(spec['notices'])} Kyongbo institutional notices and {total} original locations")


if __name__ == "__main__":
    main()
