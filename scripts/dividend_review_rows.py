"""Verify row-level evidence for selected public annual dividend filing families."""
from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit

from collector import COMPANIES, ROOT, decode, fetch, write_json
from dividend_candidates import RELATED, filing_type, normalized
from treasury_holdings import DATE

DART_HOSTS = {"dart.fss.or.kr"}
ROW_XPATH = "//table/tbody/tr | //table/thead/tr | //table/tr"
VOTE_MONTH_DAY_HEADERS = ("정기주주총회소집을위한권리주주확정기준일", "이익배당(결산배당)기준일")
NOTICE_VOTE_DATE = re.compile(
    r"주주총회\s*의결권\s*기준일은[^.]*?\((20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일\)\s*입니다\."
)
NOTICE_RIGHTS = re.compile(
    r"이에 따라 (20\d{2})년 12월 31일에 당사 주식을 보유하더라도, "
    r"추후 이사회 결의 및 공시 예정인 결산 배당 기준일에 당사 주식을 보유하지 않는 경우 "
    r"배당이 지급되지 않으니 유의하시기 바랍니다\."
)
NOTICE_DEADLINE = re.compile(r"배당기준일을 결정하여 배당기준일 2주 전까지 공시할 예정입니다\.")
ROW_ROLES = {
    "record": "record",
    "decision": "dividend",
    "result": "meeting_result",
}


def unique(items):
    matches = list(items)
    return matches[0] if len(matches) == 1 else None


def label(row):
    return re.sub(r"^\d+\.", "", normalized(row[1][0]))


def with_label(rows, name):
    return unique(row for row in rows if label(row) == name)


def filing_rows(root):
    return [(node, tuple(" ".join(cell.text_content().split()) for cell in node.xpath("./td|./th")))
            for node in root.xpath(ROW_XPATH) if node.xpath("./td|./th")]


def when(text):
    match = re.fullmatch(DATE, text)
    if not match:
        return None
    try:
        return date(*(int(part) for part in match.groups())).isoformat()
    except ValueError:
        return None


def won(text):
    if re.fullmatch(r"\d+|\d{1,3}(?:,\d{3})+", text):
        return int(text.replace(",", ""))
    return None


def record_fields(rows):
    note = with_label(rows, "기타투자판단과관련한중요사항")
    return {
        "recordDate": (with_label(rows, "기준일"), when),
        "decisionDate": (with_label(rows, "이사회결의일(결정일)"), when),
        "recordNotice": (note, lambda text: "record_only" if "결산배당결정공시가아니" in
                         normalized(text).replace("(현금배당)", "") else None),
    }


def decision_fields(rows):
    per_share = unique(row for row in rows if label(row) == "1주당배당금(원)"
                       and len(row[1]) == 3 and normalized(row[1][1]) in {"보통주", "보통주식"})
    note = unique(row for row in rows if "주주총회승인과정에서변경될수있습니다" in
                  normalized(row[1][-1]))
    return {
        "recordDate": (with_label(rows, "배당기준일"), when),
        "perShare": (per_share, won),
        "totalWon": (with_label(rows, "배당금총액(원)"), won),
        "decisionDate": (with_label(rows, "이사회결의일(결정일)"), when),
        "plannedMeeting": (with_label(rows, "주주총회예정일자"), when),
        "pendingApproval": (note, lambda _: "requires_meeting"),
    }


def legacy_approval(rows, fiscal_cycle, fiscal_year):
    decision = with_label(rows, "기타결의내용")
    if not decision:
        return None
    text = decision[1][-1]
    headings = list(re.finditer(r"제\s*(\d+)\s*호\s*의안\s*[:：]", text))
    matching = []
    for index, heading in enumerate(headings):
        end = headings[index + 1].start() if index + 1 < len(headings) else len(text)
        agenda = text[heading.start():end]
        identity = re.match(rf"^제\d+호의안[:：]제{fiscal_cycle}(?:기|(?=\())", normalized(agenda))
        if not identity or not all(term in normalized(agenda) for term in ("재무제표", "승인")):
            continue
        years = set(re.findall(r"(20\d{2})[.-]", agenda))
        if years != {fiscal_year}:
            raise ValueError("approval_fiscal_period_mismatch")
        state = re.search(r"(?:▶|→|▷)\s*(원안대로\s*승인|원안\s*가결|부결)", agenda)
        if state:
            matching.append(((decision[0], (decision[1][0], agenda[:state.end()])),
                             "부결" if state[1] == "부결" else "가결"))
    return unique(matching)


def result_fields(rows, fiscal_year, fiscal_cycle):
    per_share = unique(row for row in rows if label(row) == "1주당배당금(원)"
                       and len(row[1]) == 4 and normalized(row[1][1]) in {"보통주", "보통주식"}
                       and normalized(row[1][2]) == "기말배당금")
    cycle = unique(row[1][0] for row in rows if len(row[1]) == 1 and
                   re.fullmatch(r"제\d+기", normalized(row[1][0])))
    if not cycle or normalized(cycle) != f"제{fiscal_cycle}기":
        raise ValueError("approval_fiscal_cycle_mismatch")
    approval = unique(row for row in rows if cycle and len(row[1]) >= 4 and
                      "재무제표" in row[1][2] and "승인" in row[1][2] and
                      normalized(row[1][2]).startswith(normalized(cycle)) and
                      normalized(row[1][3]) in {"가결", "부결"})
    status = approval[1][3] if approval else None
    if approval:
        years = re.findall(r"(20\d{2})[.-]", approval[1][2])
        if years and set(years) != {fiscal_year}:
            raise ValueError("approval_fiscal_period_mismatch")
    elif legacy := legacy_approval(rows, fiscal_cycle, fiscal_year):
        approval, status = legacy
    return {
        "perShare": (per_share, won),
        "totalWon": (with_label(rows, "배당금총액(원)"), won),
        "voteDate": (with_label(rows, "의결권행사기준일"), when),
        "meetingDate": (with_label(rows, "주주총회일자"), when),
        "approval": (approval, lambda _: status),
    }


def legacy_vote_month_day(rows):
    caption = "【정관상기준일설정및변경세부내역】"
    header = unique((node, cells) for node, cells in rows if tuple(map(normalized, cells)) == VOTE_MONTH_DAY_HEADERS and
                    any(normalized(span.text_content()) == caption for span in node.xpath("../../preceding-sibling::span")))
    if not header:
        return None
    header_node, labels = header
    values = unique((node, cells) for node, cells in rows if node.getprevious() == header_node and len(cells) == len(labels))
    if not values:
        return None
    node, cells = values
    if not re.fullmatch(r"\d{2}-\d{2}", cells[0]):
        return None
    try:
        date.fromisoformat("2000-" + cells[0])
    except ValueError:
        return None
    path = node.getroottree().getpath
    anchor = labels[0] if sum(labels[0] in " ".join(values) for _, values in rows) == 1 else None
    return {"value": cells[0], "text": labels[0] + " | " + cells[0], "xpath": path(node),
            "supportingRows": [path(header_node)], **({"anchor": anchor} if anchor else {})}


def ancillary_fields(rows, fiscal_year, fiscal_cycle, role):
    if role == "vote":
        purpose = with_label(rows, "설정사유")
        if not purpose or f"제{fiscal_cycle}기정기주주총회의결권행사" not in normalized(purpose[1][-1]):
            raise ValueError("not_voting_record_date")
        return {"voteDate": (with_label(rows, "기준일"), when),
                "votePurpose": (purpose, lambda value: value)}
    title = with_label(rows, "제목")
    note = with_label(rows, "주요내용")
    if not (title and note and fiscal_year + "년결산배당" in normalized(title[1][-1]) and
            "결정후공시할예정" in normalized(note[1][-1])):
        raise ValueError("not_dividend_record_date_notice")
    fields = {"priorNotice": (note, lambda _: "record_planned"),
              "noticeConfirmationDate": (with_label(rows, "결정(확인)일자"), when)}
    rights = unique(NOTICE_RIGHTS.finditer(note[1][-1]))
    if rights and rights[1] == fiscal_year:
        fields["noticeRights"] = (note, lambda _: fiscal_year + "-12-31")
    if unique(NOTICE_DEADLINE.finditer(note[1][-1])):
        fields["noticeDeadline"] = (note, lambda _: "2주 전까지")
    vote = unique(row for row in rows if NOTICE_VOTE_DATE.search(row[1][-1]))
    if vote:
        match = NOTICE_VOTE_DATE.search(vote[1][-1])
        if match[1] == fiscal_year:
            fields["voteDate"] = (vote, lambda _: when("-".join(part.zfill(2) for part in match.groups())))
    return fields


def anchor_for(rows, selected, key):
    cells = selected[1]
    if key == "approval" and len(cells) >= 4:
        candidates = [cells[2]]
    elif key in {"recordDate", "voteDate", "meetingDate"}:
        candidates = [cells[-1], cells[0]]
        if key == "voteDate" and (match := NOTICE_VOTE_DATE.search(cells[-1])):
            candidates.insert(0, match[0])
    elif key in {"recordNotice", "pendingApproval", "priorNotice", "noticeRights", "noticeDeadline"}:
        candidates = [excerpt_for(key, cells), cells[0], cells[-1]]
    else:
        candidates = [cells[0], cells[-1]]
    return next((candidate for candidate in candidates if 4 <= len(candidate) <= 140 and sum(
        candidate in " ".join(other) for _, other in rows) == 1), None)


def excerpt_for(key, cells):
    if key == "approval":
        return " | ".join(cells[:4])
    excerpts = {
        "recordNotice": r"본 공시는 결산배당(?:\(현금배당\))? 결정 공시가 아니며",
        "pendingApproval": r"[^.\n]*주주총회 승인과정에서 변경될 수 있습니다\.",
        "priorNotice": r"당사는 20\d{2}년 사업연도\(제\d+기\) 결산 배당 기준일을[^.\n]*공시할 예정입니다\.",
        "noticeRights": NOTICE_RIGHTS,
        "noticeDeadline": NOTICE_DEADLINE,
        "voteDate": NOTICE_VOTE_DATE,
    }
    if key in excerpts:
        match = re.search(excerpts[key], cells[-1])
        if match:
            return match[0].lstrip(" -")
    return " | ".join(cells)[:150]


def build_version(spec, raw):
    from lxml import html

    receipt, role, company_id, fiscal_year, fiscal_cycle = (spec[key] for key in
        ("receipt", "role", "companyId", "fiscalYear", "fiscalCycle"))
    if (not re.fullmatch(r"\d{14}", receipt) or not re.fullmatch(r"20\d{2}", fiscal_year) or
            not re.fullmatch(r"\d+", fiscal_cycle)):
        raise ValueError("invalid_filing_identity")
    opened = urlsplit(spec["url"])
    params = parse_qs(opened.query)
    if (opened.scheme != "https" or opened.netloc not in DART_HOSTS or opened.path != "/report/viewer.do" or
            params.get("rcpNo") != [receipt] or params.get("eleId") != ["0"] or params.get("dtd") != ["HTML"] or
            not re.fullmatch(r"\d+", params.get("dcmNo", [""])[0])):
        raise ValueError("not_exact_dart_original")
    if sha256(raw).hexdigest() != spec["sha256"]:
        raise ValueError("source_digest_changed")
    document = decode(raw)
    root = html.fromstring(document, parser=html.HTMLParser(no_network=True))
    company, title, *_ = root.xpath("normalize-space(//title)").split("/")
    if company != COMPANIES[company_id][0] or role not in {*ROW_ROLES, "vote", "notice"}:
        raise ValueError("wrong_issuer_or_role")
    if role in ROW_ROLES and filing_type(title) != (ROW_ROLES[role], "own", None):
        raise ValueError("wrong_filing_title_or_scope")
    ancillary_titles = {"vote": "주주명부폐쇄기간 또는 기준일 설정", "notice": "기타 경영사항(자율공시)"}
    if role in ancillary_titles and normalized(title) != normalized(ancillary_titles[role]):
        raise ValueError("wrong_ancillary_filing_title")
    date_match = re.search(r"/\((20\d{2}\.\d{2}\.\d{2})\)", root.xpath("normalize-space(//title)"))
    received = date.fromisoformat(date_match[1].replace(".", "-")).isoformat() if date_match else ""
    if received.replace("-", "") != receipt[:8]:
        raise ValueError("receipt_date_mismatch")
    if "자회사인" in normalized(root.xpath("normalize-space(//body)"))[:600]:
        raise ValueError("subsidiary_filing")
    rows = filing_rows(root)
    if role in {"record", "decision"}:
        classification = with_label(rows, "배당구분")
        if not classification or normalized(classification[1][-1]).removesuffix("배당") != "결산":
            raise ValueError("not_annual_dividend")
    readers = {"record": record_fields, "decision": decision_fields}
    if role in readers:
        candidates = readers[role](rows)
    elif role == "result":
        candidates = result_fields(rows, fiscal_year, fiscal_cycle)
    else:
        candidates = ancillary_fields(rows, fiscal_year, fiscal_cycle, role)
    fields = {}
    tree = root.getroottree()
    for key, (row, parse) in candidates.items():
        if not row or (value := parse(row[1][-1])) is None:
            continue
        if key in {"decisionDate", "meetingDate"} and value > received:
            raise ValueError("event_after_filing_date")
        anchor = anchor_for(rows, row, key)
        fields[key] = {"value": value, "text": excerpt_for(key, row[1]), "xpath": tree.getpath(row[0]),
                       **({"anchor": anchor} if anchor else {})}
    if role == "result" and "voteDate" not in fields and (month_day := legacy_vote_month_day(rows)):
        fields["voteMonthDay"] = month_day
    return {**spec, "publishedOn": received, "fields": fields,
            "relatedReceipts": sorted(set(RELATED.findall(document)))}


def build_snapshot(specification, *, cache, refresh=False):
    versions = []
    bundles = defaultdict(dict)
    through = date.fromisoformat(specification["checkedThrough"]).isoformat()
    for spec in specification["versions"]:
        receipt = spec["receipt"]
        if not re.fullmatch(r"\d{14}", receipt):
            raise ValueError("invalid_receipt")
        path = cache / f"{receipt}.html"
        raw = fetch(spec["url"], allowed=DART_HOSTS) if refresh else path.read_bytes()
        version = build_version(spec, raw)
        if version["publishedOn"] > through:
            raise ValueError("publication_after_snapshot")
        bundle = bundles[(version["companyId"], version["fiscalYear"])]
        if version["role"] in bundle:
            raise ValueError("ambiguous_annual_result_family")
        bundle[version["role"]] = version
        versions.append(version)
        if refresh:
            path.write_bytes(raw)
    for bundle in bundles.values():
        record, decision, result = (bundle.get(role) for role in ("record", "decision", "result"))
        if record and decision and record["receipt"] not in decision["relatedReceipts"]:
            first = record["fields"].get("recordDate", {}).get("value")
            second = decision["fields"].get("recordDate", {}).get("value")
            if not first or first != second or record["publishedOn"] > decision["publishedOn"]:
                raise ValueError("missing_record_date_relation")
            decision["recordDateMatch"] = record["receipt"]
        if decision and result and decision["receipt"] not in result["relatedReceipts"]:
            raise ValueError("missing_official_family_link")
    return {"checkedThrough": through, "versions": versions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=ROOT / "research/dividend-review-sources.json")
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--refresh", action="store_true", help="Recheck the pinned public HTML against DART")
    args = parser.parse_args()
    specification = json.loads(args.manifest.read_text(encoding="utf-8"))
    args.cache.mkdir(parents=True, exist_ok=True)
    snapshot = build_snapshot(specification, cache=args.cache, refresh=args.refresh)
    write_json(args.output, snapshot)
    print(f"Verified {len(snapshot['versions'])} filing versions and "
          f"{sum(len(version['fields']) for version in snapshot['versions'])} original rows")


if __name__ == "__main__":
    main()
