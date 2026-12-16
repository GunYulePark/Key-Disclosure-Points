"""List public review candidates without resolving their DART editions."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta
from hashlib import sha256
from math import ceil
import re
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener

from check_rag_parsing import local_path
from collector import COMPANIES, KST, ROOT, CollectionError, Redirect, validate_url
from disclosure_revision_review import parse_html, words
from public_filing_candidates import category, matches_receipt_publication, save_candidates

HOST = {"kind.krx.co.kr"}
SEARCH = "https://kind.krx.co.kr/disclosure/details.do"
VIEWER = "https://kind.krx.co.kr/common/disclsviewer.do"
STOCK_CODES = {"ckd": "185750", "hold": "001630", "kb": "214390"}
PAGE_SIZE = 50
SNAPSHOT_KIND = "kind-review-candidates"
FILING_LINK = re.compile(r"openDisclsViewer\('([0-9]{14})','[^']*'\)")
COMPANY_LINK = re.compile(r"companysummary_open\('([0-9]{5})'\)")
COUNT = re.compile(r"전체\s+([0-9,]+)\s*건")


class KindRedirect(Redirect):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if (target.scheme == "https" and target.netloc == "upgrade-notice.krx.co.kr" and
                target.path == "/failover/index.html"):
            raise CollectionError("kind_service_notice")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def kind_page(company, first, last, page):
    name, _ = COMPANIES[company]
    form = {"method": "searchDetailsSub", "forward": "details_sub", "currentPageSize": PAGE_SIZE,
            "pageIndex": page, "searchCorpName": name, "repIsuSrtCd": "A" + STOCK_CODES[company],
            "fromDate": first.isoformat(), "toDate": last.isoformat(), "business": "", "marketType": ""}
    request = Request(SEARCH, data=urlencode(form).encode("utf-8"),
                      headers={"User-Agent": "Mozilla/5.0 (DisclosureDesk public source check)",
                               "Referer": SEARCH + "?method=searchDetailsMain",
                               "X-Requested-With": "XMLHttpRequest"})
    try:
        with build_opener(KindRedirect(HOST)).open(request, timeout=25) as response:
            validate_url(response.url, HOST)
            raw = response.read(2 * 1024 * 1024 + 1)
    except (URLError, OSError) as error:
        raise CollectionError("kind_source_unavailable") from error
    if len(raw) > 2 * 1024 * 1024:
        raise CollectionError("kind_response_too_large")
    return raw


def result_page(raw, company, first, last):
    root = parse_html(raw)
    tables = root.xpath("//section[contains(@class, 'scrarea')]//table")
    counters = [m for node in root.xpath("//section[contains(@class, 'paging-group')]//div")
                if "info" in node.get("class", "").split() and (m := COUNT.search(words(node)))]
    if len(counters) != 1 or len(tables) != 1:
        raise CollectionError("kind_listing_layout_changed")
    count = int(counters[0][1].replace(",", ""))
    name, _ = COMPANIES[company]
    records = []
    for row in tables[0].xpath("./tbody/tr[td]"):
        cells = row.xpath("./td")
        if count == 0 and len(cells) == 1 and words(cells[0]) == "조회된 결과값이 없습니다.":
            continue
        if len(cells) < 4:
            raise CollectionError("kind_filing_cells_missing")
        link = [a for a in cells[3].xpath(".//a[@onclick]") if FILING_LINK.search(a.get("onclick", ""))]
        identifiers = {m[1] for a in cells[2].xpath(".//a[@onclick]") if (m := COMPANY_LINK.search(a.get("onclick", "")))}
        if len(link) != 1 or identifiers != {STOCK_CODES[company][:5]} or words(cells[2]) != name:
            raise CollectionError("kind_filing_company_or_link_mismatch")
        receipt = FILING_LINK.search(link[0].get("onclick"))[1]
        published = words(cells[1])
        received = datetime.strptime(published, "%Y-%m-%d %H:%M")
        if not first <= received.date() <= last or not matches_receipt_publication(
                "KIND",company,receipt,received.date().isoformat(),received.strftime("%H:%M")):
            raise CollectionError("kind_filing_publication_mismatch")
        title = words(link[0])
        if not title:
            raise CollectionError("kind_filing_title_missing")
        records.append({"company": company, "stockCode": STOCK_CODES[company], "kindReceipt": receipt,
                        "publishedOn": received.date().isoformat(), "publishedAt": received.strftime("%H:%M"), "title": title,
                        "viewerUrl": VIEWER + "?" + urlencode({"method": "search", "acptno": receipt, "docno": ""})})
    if (not count) != (not records):
        raise CollectionError("kind_filing_count_mismatch")
    return count, records


def scan_company(company, first, last, request):
    raw = request(company, first, last, 1)
    total, records = result_page(raw, company, first, last)
    hashes = [sha256(raw).hexdigest()]
    for page in range(2, ceil(total / PAGE_SIZE) + 1):
        raw = request(company, first, last, page)
        count, more = result_page(raw, company, first, last)
        if total != count:
            raise CollectionError("kind_listing_count_changed")
        records.extend(more)
        hashes.append(sha256(raw).hexdigest())
    if len(records) != total or len({record["kindReceipt"] for record in records}) != total:
        raise CollectionError("kind_listing_incomplete")
    return total, hashes, [{**record, "category": key} for record in records if (key := category(record["title"]))]


def scan(first, last, companies, request=kind_page):
    checked_at = datetime.now(KST).isoformat(timespec="microseconds")
    stats, rows, failures = [], [], []
    for company in companies:
        try:
            total, hashes, candidates = scan_company(company, first, last, request)
        except (CollectionError, ValueError) as error:
            failures.append({"company": company, "error": str(error)})
            continue
        stats.append({"company": company, "listed": total, "pageHashes": hashes})
        rows.extend(candidates)
    return {"schemaVersion": 1, "kind": SNAPSHOT_KIND, "start": first.isoformat(), "through": last.isoformat(),
            "checkedAt": checked_at,
            "stats": stats, "failures": failures, "candidates": sorted(
                rows, key=lambda row: (row["publishedOn"], row["publishedAt"], row["kindReceipt"]), reverse=True)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    today = datetime.now(KST).date()
    parser.add_argument("--from", dest="first", type=date.fromisoformat)
    parser.add_argument("--through", type=date.fromisoformat, default=today)
    parser.add_argument("--company", action="append", choices=COMPANIES)
    parser.add_argument("--output", type=local_path, default=ROOT / ".local/kind-review-candidates/snapshot.json")
    args = parser.parse_args()
    first = args.first or args.through - timedelta(days=6)
    if first > args.through or args.through > today:
        parser.error("Receive dates must form a valid published interval.")
    snapshot = scan(first, args.through, tuple(dict.fromkeys(args.company or COMPANIES)))
    try:
        saved = save_candidates(args.output, snapshot)
    except (OSError, ValueError) as error:
        parser.exit(1, f"KIND candidate output was not updated: {error}\n")
    print(f"{len(snapshot['candidates'])} KIND candidates for DART review; {len(snapshot['failures'])} company queries failed")
    if not saved:
        print("The saved KIND list remains available, with successful company results from eligible refreshes.")
    for row in snapshot["candidates"]:
        print(row["publishedOn"], row["publishedAt"], COMPANIES[row["company"]][0], row["kindReceipt"], row["title"])
    for failure in snapshot["failures"]:
        print(failure["company"], failure["error"])
    return int(bool(snapshot["failures"]))


if __name__ == "__main__":
    raise SystemExit(main())
