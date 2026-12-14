"""Verify the three monitored issuers' board, audit and voting evidence in DART."""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from group_asset_kind_evidence import report_period
from public_kind_mirrors import verified_kind_body


MANIFEST = ROOT / "research" / "governance-preparation-sources.json"
DART = {"dart.fss.or.kr"}
SECTION_NAMES = {
    "board": "1. 이사회에 관한 사항",
    "audit": "2. 감사제도에 관한 사항",
    "agm": "3. 주주총회 등에 관한 사항",
    "executives": "1. 임원 및 직원 등의 현황",
}
DIRECTOR_ROLES = {"사내이사", "기타비상무이사", "독립이사"}
FIELD_SECTIONS = {"board":"board", "executives":"executives", "nomination":"board", "audit":"audit", "voting":"agm"}


def only(items, error):
    selected = list(items)
    if len(selected) != 1:
        raise ValueError(error)
    return selected[0]


def original(url, path, expected_hash, refresh, restore):
    fetched = refresh or (restore and not path.is_file())
    raw = fetch(url, allowed=DART) if fetched else path.read_bytes()
    if sha256(raw).hexdigest() != expected_hash:
        raise ValueError(f"governance_source_version_changed: {path.name}")
    if fetched:
        path.write_bytes(raw)
    return raw


def board_evidence(url, raw):
    root = parse_html(raw)
    row = only(root.xpath('//table[thead/tr/th[normalize-space()="이사의 수"]]/tbody/tr'),
               "governance_board_count_row_missing")
    table = row.getparent().getparent()
    heading = row_cells(table.xpath('./thead/tr')[0])
    if heading[:2] != ("이사의 수", "독립(사외)이사* 수"):
        raise ValueError("governance_board_headers_changed")
    values = row_cells(row)
    total, independent = map(int, values[:2])
    if not 0 < independent <= total:
        raise ValueError("governance_board_invalid_counts")
    return {"total": total, "independent": independent,
            **proof(url, raw, row, " | ".join(heading[:2]) + "\n" + " | ".join(values[:2]), anchor=heading[1])}


def nomination_evidence(url, raw):
    root = parse_html(raw)
    direct = "독립이사후보추천위원회를 설치하고 있지 않습니다."
    general = "이사회 내에 위원회는 별도로 설치되어 있지 않습니다."
    for excerpt in (direct, general):
        row = next((element for element in root.xpath('/html/body/p') if excerpt in words(element)), None)
        if row is not None:
            return {"committee": False, **proof(url, raw, row, excerpt, anchor=excerpt)}
    raise ValueError("governance_nomination_statement_changed")


def executive_evidence(url, raw, period):
    root = parse_html(raw)
    head = only((row for row in root.xpath('//table/thead/tr[1]')
                 if row_cells(row)[:6] == ("성명", "성별", "출생년월", "직위", "등기임원여부", "상근여부")),
                "governance_executive_headers_changed")
    table = head.getparent().getparent()
    heading, basis = table.xpath('preceding-sibling::*[position()<=2]')
    period_kr = period.strftime("%Y년 %m월 %d일")
    if period_kr not in words(basis) or words(heading) not in {"가. 임원 현황", "가. 임원의 현황"}:
        raise ValueError("governance_executive_period_changed")
    role_counts, genders, names = Counter(), Counter(), set()
    excerpt = [f"{words(heading)} · {words(basis)}", "성별 | 등기임원여부"]
    for row in table.xpath('./tbody/tr'):
        name, gender, _, _, role, *_ = row_cells(row)
        if role in {"미등기", "감사"}:
            continue
        if not name or name in names or role not in DIRECTOR_ROLES or gender not in {"남", "여"}:
            raise ValueError("governance_registered_director_ambiguous")
        names.add(name)
        role_counts[role] += 1
        genders[gender] += 1
        excerpt.append(f"{gender} | {role}")
    return {"inside": role_counts["사내이사"], "other": role_counts["기타비상무이사"],
            "independent": role_counts["독립이사"], "men": genders["남"], "women": genders["여"],
            **proof(url, raw, table, "\n".join(excerpt), anchor=words(heading))}


def audit_evidence(url, raw, period, published):
    root = parse_html(raw)
    line = only((node for node in root.xpath('/html/body/p') if ("감사위원회를 별도로 설치하고 있지 아니하며" in words(node)
                 and "상근감사 1명이 감사업무를 수행" in words(node))), "governance_audit_statement_changed")
    excerpt = words(line).split(" 있습니다.", 1)[0] + " 있습니다."
    if "제출일 현재" in excerpt:
        observed = published
    elif "작성기준일 현재" in excerpt or "당분기말 현재" in excerpt:
        observed = period
    else:
        raise ValueError("governance_audit_date_ambiguous")
    return {"committee": False, "standingAuditors": 1, "observedOn": observed.isoformat(),
            **proof(url, raw, line, excerpt, anchor="감사위원회를 별도로 설치하고 있지 아니하며")}


def voting_evidence(url, raw):
    root = parse_html(raw)
    head = only((row for row in root.xpath('//thead/tr') if row_cells(row) ==
                ("투표제도 종류", "집중투표제", "서면투표제", "전자투표제")), "governance_vote_headers_changed")
    row = only((item for item in head.getparent().getparent().xpath('./tbody/tr')
                if row_cells(item)[0] == "도입여부"), "governance_vote_adoption_ambiguous")
    if row_cells(row) != ("도입여부", "배제", "미도입", "도입"):
        raise ValueError("governance_vote_adoption_changed")
    return {"cumulativeExcluded": True, "electronicVote": True,
            **proof(url, raw, row, " | ".join(row_cells(head)) + "\n" + " | ".join(row_cells(row)), anchor="도입여부")}


def dart_sections(company, filing, published, main_cache, cache, refresh, restore):
    receipt = filing["receipt"]
    main_url = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt
    main = original(main_url, main_cache / f"{receipt}-main.html", filing["mainSha256"], refresh, restore)
    title = parse_html(main).xpath("normalize-space(//title)")
    if title != COMPANIES[company][0] + "/분기보고서/" + published.strftime('%Y.%m.%d'):
        raise ValueError("governance_wrong_issuer_or_period")
    refs = nodes(decode(main))
    sections = {}
    for key, label in SECTION_NAMES.items():
        ref = only((item for item in refs if item["rcpNo"] == receipt and item["text"] == label),
                   "governance_main_section_ambiguous")
        url = viewer_url(ref)
        sections[key] = (url, original(url, cache / f"{receipt}-{key}.html", filing["sections"][key], refresh, restore))
    return sections


def build_snapshot(manifest, main_cache, cache, refresh=False, restore=False):
    period = date.fromisoformat(manifest["periodEnd"])
    published = date.fromisoformat(manifest["publishedOn"])
    checked = date.fromisoformat(manifest["reviewedThrough"])
    if not period < published <= checked:
        raise ValueError("governance_chronology_invalid")
    main_cache.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)
    companies = {}
    for filing in manifest["filings"]:
        company, receipt = filing["companyId"], filing["receipt"]
        if company in companies or not re.fullmatch(published.strftime('%Y%m%d') + r'\d{6}', receipt):
            raise ValueError("governance_receipt_invalid")
        sections = dart_sections(company, filing, published, main_cache, cache, refresh, restore)
        board = board_evidence(*sections["board"])
        executives = executive_evidence(*sections["executives"], period)
        if board["independent"] != executives["independent"] or board["total"] != executives["inside"] + executives["other"] + executives["independent"]:
            raise ValueError("governance_director_counts_inconsistent")
        companies[company] = {"receipt": receipt, "board": board, "executives": executives,
                              "nomination": nomination_evidence(*sections["board"]),
                              "audit": audit_evidence(*sections["audit"], period, published),
                              "voting": voting_evidence(*sections["agm"])}
    if companies.keys() != COMPANIES.keys():
        raise ValueError("governance_issuer_coverage_incomplete")
    return {"periodEnd": period.isoformat(), "publishedOn": published.isoformat(),
            "reviewedThrough": checked.isoformat(), "companies": companies}


def kind_governance_rows(mirror, dart, parsed, kind_raw):
    root = parse_html(kind_raw)
    blocks = source_blocks(root)
    if report_period(root) != dart["periodEnd"]:
        raise ValueError("kind_governance_period_mismatch")
    sources = {}
    for field, part in FIELD_SECTIONS.items():
        source = dart["fields"][field]
        original_node, = parsed[part].xpath(source["xpath"])
        selector = {"executives":"table", "audit":"p", "nomination":"p"}.get(field, "table/tbody/tr")
        expected = canonical(words(original_node))
        match = only((node for node in root.xpath("/html/body/" + selector) if canonical(words(node)) == expected),
                     f"kind_governance_location_ambiguous: {field}")
        section, = match.xpath('ancestor-or-self::*[parent::body][1]/preceding-sibling::h3[@id][1]')
        heading, = section.xpath('following-sibling::*[1]')
        if words(heading) != SECTION_NAMES[part]:
            raise ValueError(f"kind_governance_section_mismatch: {field}")
        anchor = {"board":words(match), "executives":"등기임원여부", "nomination":source["excerpt"],
                  "audit":"감사위원회를 별도로 설치하고 있지 아니하며", "voting":"도입여부"}[field]
        target = proof(mirror["kindUrl"], kind_raw, match, source["excerpt"], anchor=anchor)
        if locator_state(root, blocks, (target["xpath"],), urlsplit(target["url"]).fragment)["state"] != "matched":
            raise ValueError(f"kind_governance_text_target_unverified: {field}")
        sources[field] = {"xpath":target["xpath"], "url":target["url"].replace("#:~:", "#" + section.get("id") + ":~:", 1)}
    return sources


def build_kind_snapshot(manifest, snapshot, main_cache, cache, kind_cache, refresh, restore):
    published = date.fromisoformat(snapshot["publishedOn"])
    mirrors = json.loads((ROOT / "research/group-asset-kind-sources.json").read_text(encoding="utf-8"))
    specs = [(item["companyId"],item,False) for item in manifest["filings"]]
    ckd = only((item for company,item,_ in specs if company == "ckd"), "governance_ckd_unverified")
    specs.append(("ckd",{**ckd,**manifest["ckdInitial"]},True))
    editions = []
    listings = {}
    for company, filing, initial in specs:
        receipt = filing["receipt"]
        current = snapshot["companies"][company]
        sections = dart_sections(company, filing, published, main_cache, cache, refresh, restore)
        fields = {field:{**current[field], "url":sections[part][0] + '#' + urlsplit(current[field]["url"]).fragment}
                  for field,part in FIELD_SECTIONS.items()}
        if any(sha256(sections[part][1]).hexdigest() != current[field]["sha256"] for field,part in FIELD_SECTIONS.items()):
            raise ValueError("governance_dart_field_changed")
        mirror = only((item for item in mirrors if item["company"] == company and item["dartReceipt"] == receipt
                       and item["publishedOn"] == snapshot["publishedOn"]), "kind_governance_mirror_missing")
        kind_receipt = mirror["kindReceipt"]
        needed = [f"{kind_receipt}-{part}.html" for part in ("viewer","contents","body")]
        needed.append(f"{company}-{mirror['publishedOn']}-listing.html")
        renew = refresh or (restore and not all((kind_cache / item).is_file() for item in needed))
        raw = verified_kind_body(mirror, kind_cache, listings, renew, verify_listing=True).read_bytes()
        if sha256(raw).hexdigest() != mirror["kindSha256"]:
            raise ValueError("kind_governance_source_changed")
        sources = kind_governance_rows(mirror,{"periodEnd":snapshot["periodEnd"],"fields":fields},
                                       {part:parse_html(section[1]) for part,section in sections.items()},raw)
        record = {key:mirror[key] for key in ("company","dartReceipt","kindReceipt","kindUrl","kindSha256","kindPublishedAt","publishedOn")}
        editions.append({**record,"edition":"initial" if initial or not mirror.get("dartCorrectionSha256") else "amended",
                         "sources":sources, **({"dartSources":{key:field["url"] for key,field in fields.items()}} if initial else {})})
    return {"schemaVersion":1,"periodEnd":snapshot["periodEnd"],"editions":editions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--main-cache", required=True, type=local_path)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--kind-cache", type=local_path)
    parser.add_argument("--kind-output", type=local_path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh", action="store_true")
    mode.add_argument("--restore", action="store_true")
    options = parser.parse_args()
    if bool(options.kind_cache) != bool(options.kind_output):
        parser.error("provide both --kind-cache and --kind-output")
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    snapshot = build_snapshot(manifest, options.main_cache, options.cache, options.refresh, options.restore)
    write_json(options.output, snapshot)
    print(f"Verified 4 DART sections in each of {len(snapshot['companies'])} quarterly filings")
    if options.kind_cache:
        options.kind_cache.mkdir(parents=True, exist_ok=True)
        kind = build_kind_snapshot(manifest, snapshot, options.main_cache, options.cache, options.kind_cache,options.refresh,options.restore)
        write_json(options.kind_output, kind)
        print(f"Verified 5 KIND locations in each of {len(kind['editions'])} quarterly filings")


if __name__ == "__main__":
    main()
