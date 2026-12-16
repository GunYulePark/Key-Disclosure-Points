"""Verify the KIND editions of the three issuers' interim asset disclosures."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import quote, urlsplit

from check_asset_evidence import asset_prior_column, asset_table_passage, verify_source
from check_public_citation_targets import locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from dividend_candidates import normalized
from group_asset_evidence import equity_facts
from public_kind_mirrors import verified_kind_body


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def dart_original(cache, key, url, refresh, digest=None):
    path = cache / (key + ".html")
    renew = refresh or not path.is_file()
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if renew else path.read_bytes()
    if digest and sha256(raw).hexdigest() != digest:
        raise ValueError("kind_asset_dart_original_changed")
    if renew:
        path.write_bytes(raw)
    return raw


def report_period(root):
    results = []
    for table in root.xpath("/html/body/table[position() <= 90]"):
        rows = table.xpath("./tbody/tr[position() <= 2]")
        if len(rows) != 2 or not row_cells(rows[0]) or row_cells(rows[0])[0] != "사업연도":
            continue
        end = re.fullmatch(r"(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일", row_cells(rows[1])[0])
        if end:
            results.append(date(*map(int,end.groups())).isoformat())
    if len(results) != 1:
        raise ValueError("kind_asset_cover_period_unverified")
    return results[0]


def compare_correction(entry, kind, cache, refresh):
    digest = entry.get("dartCorrectionSha256")
    existing = [candidate for candidate in kind.xpath("/html/body/table[position() <= 8]")
                if any((cells := row_cells(row)) and normalized(cells[0]) == "1.정정대상공시서류:"
                       for row in candidate.xpath("./tbody/tr"))]
    if bool(existing) != bool(digest):
        raise ValueError("kind_asset_wrong_correction_edition")
    if not digest:
        return
    receipt = entry["dartReceipt"]
    wrapper = dart_original(cache,receipt + "-main","https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt,refresh)
    correction, = [node for node in nodes(decode(wrapper)) if node["rcpNo"] == receipt and normalized(node["text"]) == "정정신고(보고)"]
    dart = parse_html(dart_original(cache,receipt + "-correction",viewer_url(correction),refresh,digest))
    paths = "/html/body/table[position() >= 1 and position() <= 5]/tbody/tr"
    rows = [tuple(map(normalized,row_cells(row))) for row in dart.xpath(paths)]
    if not rows or rows != [tuple(map(normalized,row_cells(row))) for row in kind.xpath(paths)]:
        raise ValueError("kind_asset_correction_table_differs")


def amount_proof(entry, dart, kind, raw, blocks, cache, refresh):
    section_name = "2-1. 연결 재무상태표" if dart["scope"] == "consolidated" else "4-1. 재무상태표"
    section, = [node for node in kind.xpath("/html/body/p") if normalized(words(node)) == normalized(section_name)]
    anchor, = section.xpath("preceding-sibling::h3[@id][1]/@id")
    context, table = section.xpath("following-sibling::table[position() <= 2]")
    row, = [node for node in table.xpath("./tbody/tr") if (cells := row_cells(node)) and normalized(cells[0]) == "자산총계"]
    original = parse_html(dart_original(cache,dart["sha256"],dart["url"],refresh,dart["sha256"]))
    dart_row, = original.xpath(dart["rowPath"])
    if row_cells(dart_row) != row_cells(row):
        raise ValueError("kind_asset_prior_or_current_column_differs")
    tree = kind.getroottree()
    path = tree.getpath(row)
    spec = {"companyId":entry["company"],"scope":dart["scope"],"statement":"balance_sheet","section":section_name,
            "sectionPath":tree.getpath(section),"contextPath":tree.getpath(context),"tablePath":tree.getpath(table),"unit":dart["unit"],
            "sha256":entry["kindSha256"],"url":f"{entry['kindUrl']}#{anchor}","tableIndex":0,"checks":[{
              "id":f"{entry['kindReceipt']}:{dart['scope']}","path":tree.getpath(row.xpath("./td[2]")[0]),"cell":1,
              "header":dart["header"],"row":int(path.rsplit("[",1)[-1][:-1]),"display":dart["display"],"periodEnd":dart["periodEnd"],
            }]}
    verified, = verify_source(spec,raw)
    if verified["scaledWon"] != dart["scaledWon"]:
        raise ValueError("kind_asset_scaled_amount_differs")
    excerpt = f"자산총계 | {dart['header']} | {dart['display']}{dart['unit']}"
    hit = proof(entry["kindUrl"],raw,row,excerpt,anchor="자산총계",end=dart["display"])
    prior = asset_prior_column(table,row,context,dart["periodEnd"])
    dart_table = dart_row.getparent().getparent()
    if prior != asset_prior_column(dart_table,dart_row,dart_table.getprevious(),dart["periodEnd"]):
        raise ValueError("kind_asset_comparative_header_or_period_differs")
    hit = checked_link(hit,anchor,kind,blocks)
    if prior:
        prior_row = proof(entry["kindUrl"],raw,row,prior["display"],anchor="자산총계",end=prior["display"])
        if locator_state(kind,blocks,(prior_row["xpath"],),urlsplit(prior_row["url"]).fragment)["state"] == "matched":
            hit["prior"] = {**prior,"url":checked_link(prior_row,anchor,kind,blocks)["url"]}
    result = {dart["scope"]:(hit,asset_table_passage(table,row,dart["unit"]))}
    equity = equity_facts(table,dart,entry["kindUrl"],raw,1)
    if equity.keys() != dart.get("equity", {}).keys():
        raise ValueError("kind_equity_field_scope_differs")
    for field, (proof_row, passage) in equity.items():
        original_proof = dart["equity"][field]
        before, = original.xpath(original_proof["xpath"])
        after, = kind.xpath(proof_row["xpath"])
        if row_cells(before) != row_cells(after) or proof_row["scaledWon"] != original_proof["scaledWon"]:
            raise ValueError("kind_equity_row_differs")
        result[field] = checked_equity_link(proof_row,kind,blocks), passage
    return result


def checked_link(hit, anchor, root, blocks):
    if locator_state(root,blocks,(hit["xpath"],),urlsplit(hit["url"]).fragment)["state"] != "matched":
        raise ValueError("kind_asset_locator_unverified: " + hit["xpath"])
    return {**hit,"url":hit["url"].replace("#:~:",f"#{anchor}:~:",1)}


def checked_equity_link(hit, root, blocks):
    parsed = urlsplit(hit["url"])
    path = hit["xpath"]
    if locator_state(root,blocks,(path,),parsed.fragment)["state"] != "matched":
        raise ValueError("kind_equity_row_locator_unverified: " + path)
    row, = root.xpath(path)
    label, *amounts = row_cells(row)
    encode = lambda value: quote(value,safe="").replace("-","%2D")
    fragment = ":~:text=" + encode(label) + "," + encode(" ".join(amounts))
    if locator_state(root,blocks,(path,),fragment)["state"] == "matched":
        return {**hit,"url":parsed._replace(fragment=fragment).geturl()}
    return hit


def absence_proof(entry, absent, kind, raw, blocks, cache, refresh):
    original = parse_html(dart_original(cache,absent["sha256"],absent["url"],refresh,absent["sha256"]))
    dart, = original.xpath(absent["path"])
    section, = [node for node in kind.xpath("/html/body/p") if normalized(words(node)) == "2.연결재무제표"]
    row, = section.xpath("following-sibling::p[1]")
    anchor, = section.xpath("preceding-sibling::h3[@id][1]/@id")
    if words(row) != words(dart) or words(row) != "해당사항 없습니다.":
        raise ValueError("kind_asset_consolidated_absence_differs")
    hit = proof(entry["kindUrl"],raw,row,absent["excerpt"],anchor=words(row),prefix=words(section))
    return checked_link(hit,anchor,kind,blocks), words(section) + "\n" + words(row)


def build_snapshot(cache, dart_cache, refresh, passages=None):
    expected = load("research/group-asset-kind-sources.json")
    dart = load("src/group-asset-rows.json")
    listings = {}
    output = []
    for entry in expected:
        receipt, original = entry["kindReceipt"], entry["dartReceipt"]
        required = [f"{receipt}-{part}.html" for part in ("viewer","contents","body")]
        required.append(f"{entry['company']}-{entry['publishedOn']}-listing.html")
        path = verified_kind_body(entry,cache,listings,refresh or not all((cache / item).is_file() for item in required),verify_listing=True)
        raw = path.read_bytes()
        if sha256(raw).hexdigest() != entry["kindSha256"]:
            raise ValueError("kind_asset_body_changed")
        root = parse_html(raw)
        period = report_period(root)
        original_rows = [row for row in dart["assets"] if row["receipt"] == original and row["companyId"] == entry["company"] and
                         row["periodEnd"] == period and row["publishedOn"] == entry["publishedOn"]]
        absent = [row for row in dart["consolidatedNotApplicable"] if row["receipt"] == original]
        if len(original_rows) + len(absent) != 2 or not any(row["scope"] == "separate" for row in original_rows):
            raise ValueError("kind_asset_dart_edition_unverified")
        compare_correction(entry,root,dart_cache,refresh)
        blocks = source_blocks(root)
        fragments = {}
        for row in original_rows:
            fragments.update(amount_proof(entry,row,root,raw,blocks,dart_cache,refresh))
        if absent:
            fragments["noConsolidated"] = absence_proof(entry,absent[0],root,raw,blocks,dart_cache,refresh)
        sources = {}
        for field, (source,passage) in fragments.items():
            sources[field] = {**source,"passageSha256":sha256(passage.encode("utf-8")).hexdigest()}
            if passages is not None:
                passages[f"{receipt}:{field}"] = passage
        output.append({"dartReceipt":original,"kindReceipt":receipt,"periodEnd":period,"companyId":entry["company"],
                       "publishedOn":entry["publishedOn"],"publishedAt":entry["kindPublishedAt"],"sources":sources})
    return {"schemaVersion":1,"editions":output}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=local_path, default=ROOT / ".local/group-assets/kind")
    parser.add_argument("--dart-cache", type=local_path, default=ROOT / ".local/group-assets/dart")
    parser.add_argument("--output", type=local_path)
    parser.add_argument("--passages-output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.dart_cache.mkdir(parents=True, exist_ok=True)
    passages = {}
    snapshot = build_snapshot(args.cache,args.dart_cache,args.refresh,passages)
    if args.output:
        write_json(args.output,snapshot)
    if (ROOT / "src/group-asset-kind-rows.json").exists() and snapshot != load("src/group-asset-kind-rows.json"):
        raise ValueError("kind_asset_snapshot_changed")
    if args.passages_output:
        write_json(args.passages_output,{"schemaVersion":1,"passages":passages})
    print(f"Verified {len(snapshot['editions'])} KIND editions with their DART rows and reporting periods")


if __name__ == "__main__":
    main()
