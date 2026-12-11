"""Find public annual dividend notices and AGM voting record dates for the monitored issuers."""
from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re

from lxml import html

from check_rag_parsing import local_path
from collector import COMPANIES, KST, ROOT, CollectionError, collect_filings, decode, fetch, write_json
from dividend_candidates import content_sources, normalized
from dividend_review_rows import build_version, filing_rows, with_label
from treasury_attachment_review import FilingMenus, option_values

VOTE_PURPOSE = re.compile(r"제(\d+)기정기주주총회의결권행사")
NOTICE_PERIOD = re.compile(r"(20\d{2})년사업연도\(제(\d+)기\)결산배당기준일")
FILING_KINDS = {"기타경영사항(자율공시)": "notice", "주주명부폐쇄기간또는기준일설정": "vote"}


def notice_role(title):
    text = re.sub(r"^\[[^\]]+\]", "", normalized(title))
    if text.endswith("(자회사의주요경영사항)"):
        return None
    return next((role for name, role in FILING_KINDS.items() if text == name or text.startswith(name + "(")), None)


def matching_period(rows, role):
    if role == "vote":
        purpose = with_label(rows, "설정사유")
        text = normalized(purpose[1][-1]) if purpose else ""
        if "정기주주총회" not in text:
            return None
        matched = VOTE_PURPOSE.search(text)
        return (None, matched[1] if matched else None)
    name = with_label(rows, "제목")
    heading = normalized(name[1][-1]) if name else ""
    if "배당기준일" not in heading or any(kind in heading for kind in ("분기배당", "중간배당")):
        return None
    note = with_label(rows, "주요내용")
    matched = NOTICE_PERIOD.search(normalized(note[1][-1])) if note else None
    if not matched or matched[1] + "년결산배당" not in heading:
        return (None, None)
    return matched.groups()


def single_current_filing(main, record, role):
    try:
        entry, = FilingMenus(main).menus.get("family", [])
        attrs, label = entry
        params, posted, _, title = option_values(attrs, label)
        return ("selected" in attrs and params == {"rcpNo": [record["receipt_no"]]} and
                posted.isoformat() == record["received_date"] and notice_role(title) == role and
                not normalized(title).startswith("[") and not re.search("[철정]", record["remarks"]))
    except ValueError:
        return False


def read_shortlist(rows, request):
    for record in rows:
        role = notice_role(record["title"])
        if not role:
            continue
        receipt = record["receipt_no"]
        main = decode(request(record["url"]))
        sources = content_sources(main, receipt, role)
        if len(sources) != 1:
            yield record, role, None, None, (None, None), False
            continue
        url, = sources
        raw = request(url)
        root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
        period = matching_period(filing_rows(root), role)
        if period is not None:
            yield record, role, url, raw, period, single_current_filing(main, record, role)


def source_spec(record, role, url, raw, year, cycle):
    return {"companyId": record["company_id"], "fiscalYear": year, "role": role, "receipt": record["receipt_no"],
            "url": url, "sha256": sha256(raw).hexdigest(), "fiscalCycle": cycle}


def scan(start, through, manifest, cache, request=fetch):
    listings = {company: collect_filings(company, start, through, request=request) for company in COMPANIES}
    recorded = {entry["receipt"]: entry for entry in manifest["versions"]}
    year_sources = defaultdict(lambda: defaultdict(set))
    for entry in recorded.values():
        if entry["receipt"][:8] <= through.replace("-", ""):
            year_sources[(entry["companyId"], entry["fiscalCycle"])][entry["fiscalYear"]].add(entry["receipt"])
    candidates = list(read_shortlist((row for rows, _ in listings.values() for row in rows), request))
    pinned_in_range = {entry["receipt"] for entry in recorded.values() if entry["role"] in {"notice", "vote"} and
                       start.replace("-", "") <= entry["receipt"][:8] <= through.replace("-", "")}
    if not pinned_in_range <= {record["receipt_no"] for record, *_ in candidates}:
        raise CollectionError("pinned_annual_notice_missing_from_scan")
    verified_notices = {}
    for record, role, url, raw, (year, cycle), exact in candidates:
        if role == "notice" and exact and year and cycle:
            source = source_spec(record, role, url, raw, year, cycle)
            receipt = source["receipt"]
            if receipt in recorded and source != recorded[receipt]:
                continue
            try:
                filing = build_version(source, raw)
            except ValueError:
                continue
            verified_notices[receipt] = filing
            year_sources[(record["company_id"], cycle)][year].add(receipt)

    results = []
    for record, role, url, raw, (year, cycle), exact in candidates:
        receipt = record["receipt_no"]
        company = record["company_id"]
        sources = year_sources[(company, cycle)]
        basis = []
        if not year and len(sources) == 1:
            year, = sources
            basis = sorted(sources[year])
        result = {"receipt": receipt, "companyId": company, "publishedOn": record["received_date"],
                  "role": role, "mainUrl": record["url"], "fiscalYear": year, "fiscalCycle": cycle}
        if not url:
            result["state"] = "original_unavailable"
        elif not exact:
            result["state"] = "version_review_required"
        elif not year or not cycle or len(sources) > 1:
            result["state"] = "fiscal_period_unconfirmed"
        else:
            source = source_spec(record, role, url, raw, year, cycle)
            try:
                filing = verified_notices.get(receipt) or build_version(source, raw)
            except ValueError:
                result["state"] = "row_review_required"
            else:
                previous = recorded.get(receipt)
                if previous and source != previous:
                    result["state"] = "pinned_source_changed"
                else:
                    result["state"] = "already_pinned" if previous else "new_candidate"
                    result["source"] = source
                    result["fiscalEvidenceReceipts"] = basis
                    result["fields"] = filing["fields"]
        if raw is not None:
            cache.mkdir(parents=True, exist_ok=True)
            cache_name = f"{receipt}-{sha256(raw).hexdigest()}.html"
            (cache / cache_name).write_bytes(raw)
            result["cachedOriginal"] = cache_name
        results.append(result)
    return {"from": start, "through": through, "coverage": {company: info for company, (_, info) in listings.items()},
            "candidates": sorted(results, key=lambda result: result["receipt"], reverse=True)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=date.fromisoformat, required=True)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    parser.add_argument("--cache", type=local_path, required=True)
    parser.add_argument("--output", type=local_path, required=True)
    args = parser.parse_args()
    if not args.start <= args.through <= datetime.now(KST).date():
        parser.error("Use a completed or current public date range.")
    manifest = json.loads((ROOT / "research/dividend-review-sources.json").read_text(encoding="utf-8"))
    result = scan(args.start.isoformat(), args.through.isoformat(), manifest, args.cache)
    write_json(args.output, result)
    states = defaultdict(int)
    for candidate in result["candidates"]:
        states[candidate["state"]] += 1
    print(json.dumps({"listed": sum(value["total"] for value in result["coverage"].values()),
                      "candidates": len(result["candidates"]), "states": states}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (CollectionError, ValueError) as error:
        raise SystemExit(f"annual_dividend_notice_scan_failed: {error}") from None
