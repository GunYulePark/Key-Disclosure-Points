"""Verify the official KIND receipts for the KOSPI asset threshold review."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit, urlunsplit

from check_asset_evidence import node_at, text, verify_source
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json


MANIFEST = ROOT / "research" / "krx-threshold-sources.json"
HOSTS = {"kind.krx.co.kr"}


def official_bytes(spec, cache, suffix, refresh):
    url = urlsplit(spec["url"])
    if (url.scheme != "https" or url.netloc not in HOSTS or not url.path.startswith("/external/")
            or spec["companyId"] not in COMPANIES):
        raise ValueError("krx_threshold_unexpected_source")
    path = cache / (spec["companyId"] + suffix + ".html")
    raw = fetch(urlunsplit(url._replace(fragment="")), allowed=HOSTS) if refresh else path.read_bytes()
    if sha256(raw).hexdigest() != spec["sha256"]:
        raise ValueError("krx_threshold_source_changed")
    if refresh:
        path.write_bytes(raw)
    return raw


def verify_english_report(spec, raw):
    from lxml import html

    root = html.document_fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    name = COMPANIES[spec["companyId"]][0]
    identity = text(node_at(root, '//*[@id="Overview_1"]'))
    issuer = re.search(r"1\. 기업명\s+(?:\(주\)|주식회사)\s*(\S+)\s+2\.", identity)
    if not issuer or issuer[1] != name or "보고서 작성 기준일 " + spec["publishedOn"] not in identity:
        raise ValueError("krx_threshold_wrong_issuer")
    section = node_at(root, '//*[@id="DetailedPrinciple_2-1"]')
    if urlsplit(spec["url"]).fragment != section.get("id"):
        raise ValueError("krx_threshold_wrong_section")
    heading = node_at(section, './div/span[normalize-space(.)="영문공시 비율"]')
    ratio, = heading.getparent().xpath('./table-group')
    if text(ratio) != spec["ratio"]:
        raise ValueError("krx_threshold_english_ratio_changed")
    if spec.get("annualMeetingResultOn"):
        rows = [(row, text(row)) for row in section.xpath('.//tr') if len(row.xpath('./td')) >= 3]
        published = spec["annualMeetingResultOn"]
        matching = [(row, value) for row, value in rows if "Outcome of Annual Shareholders' Meeting" in value
                    and "정기주주총회결과" in value and published in value.replace(".", "-")]
        if len(matching) != 1 or published > spec["publishedOn"]:
            raise ValueError("krx_threshold_wrong_english_meeting_row")
        row, excerpt = matching[0]
    else:
        row, = section.xpath('.//tr[normalize-space(.)=$sentence]', sentence=spec["noEnglishText"])
        excerpt = text(row)
    return {**spec, "rowPath": root.getroottree().getpath(row), "ratioPath": root.getroottree().getpath(ratio),
            "excerpt": excerpt}


def build_snapshot(specification, cache, refresh=False):
    from lxml import html

    cache.mkdir(parents=True, exist_ok=True)
    checked = date.fromisoformat(specification["checkedThrough"]).isoformat()
    assets = {}
    reports = {}
    for spec in specification["annual2024"]:
        raw = official_bytes(spec, cache, "-annual-2024", refresh)
        fact, = verify_source(spec, raw)
        receipt = fact["receipt"]
        published = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()
        asset = {name: fact[name] for name in ("scope", "periodEnd", "unit", "display", "scaledWon", "header",
                                              "cellPath", "url", "sha256", "receipt")}
        asset["publishedOn"] = published
        if spec.get("consolidatedAbsencePath"):
            root = html.document_fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
            no_consolidated = node_at(root, spec["consolidatedAbsencePath"])
            heading, = no_consolidated.xpath("preceding-sibling::*[1]")
            anchor, = heading.xpath("preceding-sibling::h3[@id][1]/@id")
            if text(heading) != "2. 연결재무제표" or text(no_consolidated) != "해당사항 없습니다.":
                raise ValueError("krx_threshold_unverified_consolidated_absence")
            asset["noConsolidated"] = {"url": urlunsplit(urlsplit(spec["url"])._replace(fragment=anchor)),
                                       "excerpt": text(no_consolidated)}
        if not asset["periodEnd"] < published <= checked or spec["companyId"] in assets:
            raise ValueError("krx_threshold_ambiguous_asset")
        assets[spec["companyId"]] = asset

    for spec in specification["englishReported"]:
        report = verify_english_report(spec, official_bytes(spec, cache, "-governance-2026", refresh))
        if not report["publishedOn"] <= checked or spec["companyId"] in reports:
            raise ValueError("krx_threshold_ambiguous_report")
        reports[spec["companyId"]] = report
    if set(assets) != set(COMPANIES) or set(reports) != set(COMPANIES):
        raise ValueError("krx_threshold_incomplete_issuer_coverage")
    return {"checkedThrough": checked, "annual2024": assets, "englishReported": reports}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    data = build_snapshot(json.loads(MANIFEST.read_text(encoding="utf-8")), options.cache, options.refresh)
    write_json(options.output, data)
    print(f"Verified {len(data['annual2024'])} original asset cells and {len(data['englishReported'])} English report rows")


if __name__ == "__main__":
    main()
