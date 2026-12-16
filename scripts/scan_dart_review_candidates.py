"""Collect recent public DART list rows for the three review issuers."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta

from check_rag_parsing import local_path
from collector import COMPANIES, KST, ROOT, CollectionError, collect_filings
from public_filing_candidates import category, matches_receipt_publication, save_candidates

SNAPSHOT_KIND = "dart-review-candidates"


def scan(first, last, companies, collect=collect_filings):
    start, through = first.isoformat(), last.isoformat()
    checked_at = datetime.now(KST).isoformat(timespec="microseconds")
    stats, failures, candidates = [], [], []
    for company in companies:
        try:
            rows, coverage = collect(company, start, through)
            if any(not matches_receipt_publication("DART",company,row["receipt_no"],row["received_date"]) for row in rows):
                raise CollectionError("filing_receipt_day_mismatch")
        except CollectionError as error:
            failures.append({"company": company, "error": str(error)})
            continue
        stats.append({"company": company, "listed": coverage["total"], "pageHashes": coverage["response_hashes"]})
        for row in rows:
            if label := category(row["title"]):
                candidates.append({"company": company, "dartReceipt": row["receipt_no"], "publishedOn": row["received_date"],
                                   "title": row["title"], "category": label})
    return {"schemaVersion": 1, "kind": SNAPSHOT_KIND, "start": start, "through": through,
            "checkedAt": checked_at, "stats": stats, "failures": failures,
            "candidates": sorted(candidates, key=lambda row: row["dartReceipt"], reverse=True)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    today = datetime.now(KST).date()
    parser.add_argument("--from", dest="first", type=date.fromisoformat)
    parser.add_argument("--through", type=date.fromisoformat, default=today)
    parser.add_argument("--company", action="append", choices=COMPANIES)
    parser.add_argument("--output", type=local_path, default=ROOT / ".local/dart-review-candidates/snapshot.json")
    args = parser.parse_args()
    first = args.first or args.through - timedelta(days=6)
    if first > args.through or args.through > today:
        parser.error("Receive dates must form a valid published interval.")
    snapshot = scan(first, args.through, tuple(dict.fromkeys(args.company or COMPANIES)))
    try:
        saved = save_candidates(args.output, snapshot)
    except (OSError, ValueError) as error:
        parser.exit(1, f"DART candidate output was not updated: {error}\n")
    print(f"{len(snapshot['candidates'])} DART candidates; {len(snapshot['failures'])} company queries failed")
    if not saved:
        print("The saved DART list remains available, with successful company results from eligible refreshes.")
    for row in snapshot["candidates"]:
        print(row["publishedOn"], COMPANIES[row["company"]][0], row["dartReceipt"], row["title"])
    for failure in snapshot["failures"]:
        print(failure["company"], failure["error"])
    return int(bool(snapshot["failures"]))


if __name__ == "__main__":
    raise SystemExit(main())
