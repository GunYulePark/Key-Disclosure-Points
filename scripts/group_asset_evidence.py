"""Reproduce the three monitored issuers' official asset rows for the workbench."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from case_pack import compact
from check_asset_evidence import asset_prior_column, asset_table_passage, source_receipt, verify_source
from check_rag_parsing import local_path
from check_public_citation_targets import locator_state, source_blocks
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words


MANIFEST = ROOT / "research" / "group-asset-sources.json"
DART = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
PERIODS = {"2025-12-31": "사업보고서", "2026-03-31": "분기보고서", "2026-06-30": "반기보고서", "2026-09-30": "분기보고서"}


def cached_html(cache, filename, url, refresh):
    path = cache / filename
    return fetch(url, allowed={"dart.fss.or.kr"}) if refresh or not path.is_file() else path.read_bytes()


def equity_facts(table, original, url, raw, column):
    scope, unit, header = original["scope"], original["unit"], original["header"]
    if unit != "원":
        raise ValueError("unverified_equity_statement_unit")
    labels = {"자본총계": f"{scope}Equity"}
    if scope == "consolidated":
        labels["비지배지분"] = "noncontrollingInterest"
    found = {}
    for row in table.xpath("./tbody/tr"):
        cells = row_cells(row)
        field = labels.get(compact(cells[0])) if cells else None
        if not field:
            continue
        if field in found or column >= len(cells) or not re.fullmatch(r"(?:-?\d{1,3}(?:,\d{3})*|\(\d{1,3}(?:,\d{3})*\))", cells[column]):
            raise ValueError("unverified_equity_statement_amount")
        amount = cells[column]
        signed = amount.replace(",", "").replace("(", "-").replace(")", "")
        hit = proof(url, raw, row, f"{cells[0]} | {header} | {amount}{unit}", anchor=cells[0], end=amount)
        passage = asset_table_passage(table, row, unit)
        found[field] = ({**hit, "display":amount, "scaledWon":str(int(signed)),
                         "passageSha256":sha256(passage.encode("utf-8")).hexdigest()}, passage)
    if f"{scope}Equity" not in found:
        raise ValueError("equity_total_row_missing")
    return found


def build_snapshot(specification, cache, refresh=False, passages=None):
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
        root = parse_html(raw)
        row, = root.xpath(fact["rowPath"])
        table, = root.xpath(spec["tablePath"])
        context, = root.xpath(spec["contextPath"])
        blocks = source_blocks(root)
        if prior := asset_prior_column(table,row,context,fact["periodEnd"]):
            prior_row = proof(spec["url"],raw,row,prior["display"],anchor="자산총계",end=prior["display"])
            if locator_state(root,blocks,(prior_row["xpath"],),urlsplit(prior_row["url"]).fragment)["state"] == "matched":
                assets[key]["prior"] = {**prior,"url":prior_row["url"]}
        passage = asset_table_passage(table,row,fact["unit"])
        assets[key].update(receipt=receipt, publishedOn=published, passageSha256=sha256(passage.encode("utf-8")).hexdigest())
        if passages is not None:
            passages[f"{receipt}:{fact['scope']}"] = passage
        equity = equity_facts(table, fact, spec["url"], raw, check["cell"])
        for field, (source, original) in equity.items():
            if locator_state(root, blocks, (source["xpath"],), urlsplit(source["url"]).fragment)["state"] != "matched":
                raise ValueError(f"group_equity_amount_location_unverified: {receipt}:{field}")
            if passages is not None:
                passages[f"{receipt}:{field}"] = original
        assets[key]["equity"] = {field:source for field, (source, _) in equity.items()}
        if edition := spec.get("edition"):
            source = proof(spec["url"], raw, row, fact["display"], anchor="자산총계", end=fact["display"])
            if locator_state(root, blocks, (source["xpath"],), urlsplit(source["url"]).fragment)["state"] != "matched":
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
        passage = "2. 연결재무제표\n" + words(location)
        if passages is not None:
            passages[f"{receipt}:noConsolidated"] = passage
        absence[key] = {**spec, "publishedOn": published, "excerpt": "2. 연결재무제표 | 해당사항 없습니다.",
                        "passageSha256":sha256(passage.encode("utf-8")).hexdigest()}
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
    parser.add_argument("--output", type=Path)
    parser.add_argument("--passages-output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    passages = {}
    data = build_snapshot(json.loads(MANIFEST.read_text(encoding="utf-8")), options.cache, options.refresh, passages)
    if options.output:
        write_json(options.output, data)
    if options.passages_output:
        write_json(options.passages_output,{"schemaVersion":1,"passages":passages})
    print(f"Verified {len(data['assets'])} exact asset cells and {len(data['consolidatedNotApplicable'])} reported absences")


if __name__ == "__main__":
    main()
