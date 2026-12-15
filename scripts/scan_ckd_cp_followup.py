"""Find public follow-up material for Jongkundang's 2026 CP review."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
import json
import re
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit

from check_rag_parsing import local_path
from collector import KST, ROOT, CollectionError, collect_filings, decode, digest, fetch, validate_url, write_json
from disclosure_revision_review import parse_html, snapshot_lock, words
from scan_kind_review_candidates import kind_page, scan_company

START = date(2026, 7, 22)
FTC_HOST = {"www.ftc.go.kr"}
FTC_PRESS = "https://www.ftc.go.kr/www/selectBbsNttList.do"
FTC_CP_TERMS = ("평가증", "자율준수")
KOFAIR_HOST = {"www.kofair.or.kr"}
KOFAIR_PRESS = "https://www.kofair.or.kr/home/board/brdList.do?menu_cd=000044"
KOFAIR_FORUM = "https://www.kofair.or.kr/home/board/brdDetail.do?menu_cd=000043&num=2362"
CKD_HOST = {"www.ckdpharm.com"}
CKD_CERTIFICATES = "https://www.ckdpharm.com/esg/csm_ww08.do"
CP_TITLE = "공정거래자율준수프로그램운영현황"
PERIODIC = re.compile(r"^(?:\[(?:기재|첨부)?정정\])?\s*(?:사업|반기|분기)보고서(?:\s*\(|$)")


def cp_filing(title):
    return CP_TITLE in re.sub(r"\s+", "", title)


def dart_candidates(today):
    rows, coverage = collect_filings("ckd", START.isoformat(), today.isoformat())
    def public_row(row):
        return {"id": row["receipt_no"], "publishedOn": row["received_date"],
                "title": row["title"], "url": row["url"]}
    return {"listCount": coverage["total"], "first": START.isoformat(), "last": today.isoformat(),
            "candidates": [public_row(row) for row in rows if cp_filing(row["title"])],
            "periodicCandidates": [public_row(row) for row in rows if PERIODIC.match(row["title"])]}


def kind_candidates(today):
    total, _, rows = scan_company("ckd", START, today, kind_page)
    def public_row(row):
        return {"id": row["kindReceipt"], "publishedOn": row["publishedOn"], "publishedAt": row["publishedAt"],
                "title": row["title"], "url": row["viewerUrl"]}
    return {"listCount": total, "first": START.isoformat(), "last": today.isoformat(),
            "candidates": [public_row(row) for row in rows if cp_filing(row["title"])],
            "periodicCandidates": [public_row(row) for row in rows if PERIODIC.match(row["title"])]}


def cp_press_title(title):
    clean = re.sub(r"\s+", "", title).upper()
    return ("CP" in clean or "공정거래자율준수" in clean) and any(
        word in clean for word in ("평가", "우수기업", "포럼"))


def ftc_press_candidates(today, term):
    url = FTC_PRESS + "?" + urlencode(dict(bordCd=3,key=12,searchCtgry="01,02",searchCnd="all",searchKrwd=term,pageUnit=50))
    root = parse_html(fetch(url, allowed=FTC_HOST))
    rows = root.xpath("//table[caption[contains(.,'보도자료 목록')]]/tbody/tr")
    next_page = root.xpath("//div[@class='pagination w-page']/a[@class='page-navi next']/@href")
    if not rows or root.xpath("//input[@id='searchKrwd']/@value") != [term] or len(next_page) != 1:
        raise CollectionError("ftc_press_coverage_unverified")
    next_index = parse_qs(urlsplit(next_page[0]).query).get("pageIndex")
    if next_index not in (["1"], ["2"]):
        raise CollectionError("ftc_press_coverage_unverified")
    candidates = []
    dates = []
    for row in rows:
        cells = row.xpath("./td")
        links = row.xpath(".//a[contains(@href,'selectBbsNttView.do')][contains(@href,'nttSn=')]")
        if len(cells) != 6 or len(links) != 1:
            raise CollectionError("ftc_press_row_changed")
        link = urljoin(url, links[0].get("href"))
        params = parse_qs(urlsplit(validate_url(link, FTC_HOST)).query)
        article = params.get("nttSn", [])
        if len(article) != 1 or not article[0].isdigit() or params.get("bordCd") != ["3"]:
            raise CollectionError("ftc_press_link_changed")
        posted, title = date.fromisoformat(words(cells[4])), words(links[0])
        dates.append(posted)
        if posted <= today and cp_press_title(title):
            public_url = "https://www.ftc.go.kr/www/selectBbsNttView.do?" + urlencode(
                dict(key=12, bordCd=3, searchCtgry="01,02", nttSn=article[0]))
            candidates.append({"id": article[0], "publishedOn": posted.isoformat(),
                               "title": title, "url": public_url})
    if dates != sorted(dates,reverse=True) or next_index == ["2"] and dates[-1] >= START:
        raise CollectionError("ftc_press_reporting_period_unverified")
    return {"term":term,"url":url,"listCount":len(rows),"candidates":candidates}


def ftc_candidates(today):
    queries = [ftc_press_candidates(today,term) for term in FTC_CP_TERMS]
    by_article = {}
    for query in queries:
        for row in query.pop("candidates"):
            prior = by_article.setdefault(row["id"],row)
            if prior != row:
                raise CollectionError("ftc_press_candidate_mismatch")
    candidates = sorted(by_article.values(),key=lambda row: (row["publishedOn"],int(row["id"])),reverse=True)
    return {"url":queries[0]["url"],"listCount":sum(query["listCount"] for query in queries),"queries":queries,"candidates":candidates}


def kofair_candidates(today):
    board = json.loads(decode(fetch(KOFAIR_PRESS, allowed=KOFAIR_HOST)))
    forum = json.loads(decode(fetch(KOFAIR_FORUM, allowed=KOFAIR_HOST)))
    if not board.get("brdList") or forum.get("brd", {}).get("num") != 2362:
        raise CollectionError("kofair_list_or_forum_missing")
    recent = []
    rows = board["brdList"]
    for item in rows:
        posted = date.fromisoformat(item["write_dt"])
        if posted <= today and cp_press_title(item["title"]):
            article = str(int(item["num"]))
            recent.append({"id": article, "publishedOn": posted.isoformat(), "title": item["title"],
                           "url": urljoin(KOFAIR_PRESS, f"brdDetail.do?menu_cd=000044&num={article}")})
    notice = forum["brd"]
    return {"url": KOFAIR_PRESS, "firstPageCount": len(rows), "candidates": recent,
            "forum": {"url": KOFAIR_FORUM, "id": "2362", "publishedOn": notice["write_dt"],
                      "title": notice["title"], "contentSha256": digest(notice["cont"].encode("utf-8"))}}


def ckd_certificate():
    root = parse_html(fetch(CKD_CERTIFICATES, allowed=CKD_HOST))
    cards = root.xpath("//a[@href='#popupCP'][img]/..")
    if len(cards) != 1:
        raise CollectionError("ckd_cp_certificate_card_changed")
    card, = cards
    links = card.xpath("./a[@href='#popupCP']/img/@src")
    if len(links) != 1:
        raise CollectionError("ckd_cp_certificate_image_missing")
    image = validate_url(urljoin(CKD_CERTIFICATES, links[0]), CKD_HOST)
    raw = fetch(image, allowed=CKD_HOST)
    if not raw.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
        raise CollectionError("ckd_cp_certificate_image_changed")
    return {"url": CKD_CERTIFICATES, "text": words(card), "imageUrl": image, "imageSha256": digest(raw)}


def scan(now):
    today = now.date()
    checked_at = now.isoformat(timespec="seconds")
    scans = {"DART": dart_candidates, "KIND": kind_candidates, "공정위": ftc_candidates,
             "조정원": kofair_candidates, "종근당": lambda _: ckd_certificate()}
    success, failures = {}, {}
    with ThreadPoolExecutor(max_workers=len(scans)) as pool:
        pending = {name: pool.submit(check, today) for name, check in scans.items()}
        for name, check in pending.items():
            try:
                success[name] = {**check.result(), "observedAt": checked_at}
            except (CollectionError, ValueError, KeyError, TypeError) as error:
                failures[name] = str(error) if isinstance(error, CollectionError) else type(error).__name__
    return {"scope": "ckd-cp-2026-public-candidates", "checkedAt": checked_at,
            "sources": success, "failures": failures}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=local_path, default=ROOT / ".local/cp-followup/latest.json")
    args = cli.parse_args()
    result = scan(datetime.now(KST))
    with snapshot_lock(args.out):
        previous = json.loads(args.out.read_text(encoding="utf-8")) if args.out.is_file() else result
        if previous.get("scope") != result["scope"]:
            raise ValueError("output_contains_unrelated_data")
        if previous["checkedAt"] <= result["checkedAt"]:
            last_good = {**previous.get("lastGoodSources", {}), **previous["sources"]}
            result["lastGoodSources"] = {key: last_good[key] for key in result["failures"] if key in last_good}
            write_json(args.out, result)
    print(json.dumps(result, ensure_ascii=False))
    return 1 if result["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
