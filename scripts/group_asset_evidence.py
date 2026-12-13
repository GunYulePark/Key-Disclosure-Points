"""Reproduce the three monitored issuers' official asset rows for the workbench."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from check_asset_evidence import source_receipt, verify_source
from check_rag_parsing import local_path
from check_public_citation_targets import locator_state, source_blocks
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof


MANIFEST = ROOT / "research" / "group-asset-sources.json"
DART = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
PERIODS = {"2025-12-31": "사업보고서", "2026-03-31": "분기보고서", "2026-06-30": "반기보고서", "2026-09-30": "분기보고서"}


def cached_html(cache, filename, url, refresh):
    path = cache / filename
    return fetch(url, allowed={"dart.fss.or.kr"}) if refresh or not path.is_file() else path.read_bytes()


def build_snapshot(specification, cache, refresh=False):
    from lxml import html

    cache.mkdir(parents=True, exist_ok=True)
    checked = date.fromisoformat(specification["checkedThrough"]).isoformat()
    mains = {}
    assets = {}
    absence = {}

    def verify_source_identity(spec, period, section):
        url = spec["url"]
        receipt = source_receipt(url)
        company = COMPANIES[spec["companyId"]][0]
        published = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()
        if period not in PERIODS or not period <= published <= checked or not re.fullmatch(r"[a-f0-9]{64}", spec["sha256"]):
            raise ValueError("invalid_group_asset_period_or_publication")
        if receipt not in mains:
            raw_main = cached_html(cache, receipt + "-main.html", DART + receipt, refresh)
            main = decode(raw_main)
            title = html.document_fromstring(main).xpath("normalize-space(//title)")
            lineage = [node for node in nodes(main) if node["rcpNo"] == receipt]
            mains[receipt] = raw_main, title, lineage
        _, title, lineage = mains[receipt]
        if title != f"{company}/{PERIODS[period]}/{published.replace('-', '.')}" or not any(
            node["text"] == section and viewer_url(node) == url for node in lineage
        ):
            raise ValueError("group_asset_wrong_issuer_or_viewer")
        if edition := spec.get("edition"):
            correction = "정정신고(보고)" in {"".join(node["text"].split()) for node in lineage}
            if edition not in {"original", "amended"} or correction != (edition == "amended"):
                raise ValueError("group_asset_edition_scope_mismatch")
        raw = cached_html(cache, spec["sha256"] + ".html", url, refresh)
        if sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("group_asset_original_changed")
        return receipt, published, raw

    originals = {}
    for spec in specification["sources"]:
        check, = spec["checks"]
        receipt, published, raw = verify_source_identity(spec, check["periodEnd"], spec["section"])
        fact, = verify_source(spec, raw)
        key = (spec["companyId"], fact["periodEnd"], receipt, fact["scope"])
        if key in assets:
            raise ValueError("duplicate_group_asset_row")
        assets[key] = {name: fact[name] for name in ("companyId", "companyName", "periodEnd", "scope", "unit", "display",
                                                   "scaledWon", "url", "sha256", "rowPath", "header", "headerPath")}
        assets[key].update(receipt=receipt, publishedOn=published)
        if edition := spec.get("edition"):
            root = parse_html(raw)
            row, = root.xpath(fact["rowPath"])
            source = proof(spec["url"], raw, row, fact["display"], anchor="자산총계", end=fact["display"])
            if locator_state(root, source_blocks(root), (source["xpath"],), urlsplit(source["url"]).fragment)["state"] != "matched":
                raise ValueError("group_asset_amount_location_unverified")
            assets[key].update(edition=edition, rowUrl=source["url"])
        originals[spec["sha256"]] = raw

    for spec in specification["consolidatedNotApplicable"]:
        receipt, published, raw = verify_source_identity(spec, spec["periodEnd"], "2. 연결재무제표")
        page = html.document_fromstring(decode(raw))
        location, = page.xpath(spec["path"])
        if " ".join(location.text_content().split()) != "해당사항 없습니다." or receipt != spec["receipt"]:
            raise ValueError("group_asset_unverified_consolidated_status")
        key = (spec["companyId"], spec["periodEnd"], receipt, "consolidated")
        if key in assets or key in absence:
            raise ValueError("ambiguous_group_asset_consolidated_status")
        if (standalone := assets.get(key[:3] + ("separate",))) is None or standalone.get("edition") != spec.get("edition"):
            raise ValueError("group_asset_consolidated_receipt_mismatch")
        absence[key] = {**spec, "publishedOn": published, "excerpt": "2. 연결재무제표 | 해당사항 없습니다."}
        originals[spec["sha256"]] = raw

    scope = {key[:3] for key in assets}
    if {key[:2] for key in scope} != {(company, period) for company in COMPANIES for period in PERIODS}:
        raise ValueError("group_asset_period_coverage_incomplete")
    for company, period, receipt in scope:
        separate = assets.get((company, period, receipt, "separate"))
        consolidated = assets.get((company, period, receipt, "consolidated")) or absence.get((company, period, receipt, "consolidated"))
        if separate is None or consolidated is None or separate.get("edition") != consolidated.get("edition"):
            raise ValueError("group_asset_scopes_use_different_receipts")
    for receipt, (main, _, _) in mains.items():
        (cache / (receipt + "-main.html")).write_bytes(main)
    for digest, raw in originals.items():
        (cache / (digest + ".html")).write_bytes(raw)
    return {"checkedThrough": checked, "assets": list(assets.values()), "consolidatedNotApplicable": list(absence.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    data = build_snapshot(json.loads(MANIFEST.read_text(encoding="utf-8")), options.cache, options.refresh)
    write_json(options.output, data)
    print(f"Verified {len(data['assets'])} exact asset cells and {len(data['consolidatedNotApplicable'])} reported absences")


if __name__ == "__main__":
    main()
