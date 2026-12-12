"""Recheck published Kyongbo notice excerpts at the registered HTML locations."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from urllib.parse import urlsplit

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, fetch
from disclosure_revision_review import parse_html, words
from prepare_public_event_evidence import text_fragment


PUBLISHERS = {
    "건강보험심사평가원": "www.hira.or.kr",
    "대한병원협회": "www.kha.or.kr",
    "대한약사회": "kpanet.or.kr",
}


def verify_notice(notice, raw):
    root = parse_html(raw)
    blocks = source_blocks(root)
    title, = root.xpath(notice["titleXPath"])
    date, = root.xpath(notice["dateXPath"])
    record = [canonical(words(title)), canonical(words(date))]
    if canonical(notice["title"]) != record[0] or notice["date"] not in record[1] or "경보제약" not in record[0]:
        raise ValueError(f"court_notice_identity_changed: {notice['id']}")
    for row in notice["rows"]:
        node, = root.xpath(row["xpath"])
        record.append(canonical(words(node)))
        fragment = text_fragment({"anchor": [row["anchor"]]})
        if canonical(row["excerpt"]) not in record[-1] or locator_state(root, blocks, (row["xpath"],), fragment[1:])["state"] != "matched":
            raise ValueError(f"court_notice_original_location_unverified: {row['key']}")
    if sha256("\n".join(record).encode()).hexdigest() != notice["contentSha256"]:
        raise ValueError(f"court_notice_content_changed: {notice['id']}")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    spec = json.loads((ROOT / "src/kyongbo-court-notices.json").read_text(encoding="utf-8"))
    if spec["schemaVersion"] != 1 or spec["company"] != "kb":
        raise ValueError("court_notice_schema_invalid")
    args.cache.mkdir(parents=True, exist_ok=True)
    total = 0
    for notice in spec["notices"]:
        host = PUBLISHERS[notice["publisher"]]
        address = urlsplit(notice["url"])
        if address.scheme != "https" or host != address.netloc or address.fragment or "/" in notice["id"] or "\\" in notice["id"]:
            raise ValueError("court_notice_source_invalid")
        local = args.cache / (notice["id"] + ".html")
        download = args.refresh or not local.exists()
        raw = fetch(notice["url"], allowed={host}) if download else local.read_bytes()
        verify_notice(notice, raw)
        if download:
            local.write_bytes(raw)
        total += len(notice["rows"])
    print(f"Verified {len(spec['notices'])} Kyongbo institutional notices and {total} original locations")


if __name__ == "__main__":
    main()
