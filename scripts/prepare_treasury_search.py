"""Build the public treasury search corpus from fixed DART sections, without evaluation data."""
from __future__ import annotations

import argparse
from datetime import date
import json
from pathlib import Path
import re
from urllib.parse import quote

from check_rag_parsing import local_path
from collector import ROOT, decode, digest, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_chunks import Group, Part, chunk_id, origin_id, structure_chunks
from disclosure_revision_review import parse_html, row_cells, words
from dividend_candidates import normalized
from dividend_review_rows import unique
from treasury_attachment_review import read_listing, report_url
from treasury_holdings import DATE, dates, stock_count

MANIFEST = ROOT / "research" / "treasury-search-sources.json"
ISSUERS = {"종근당": ("185750", "00992871"), "종근당홀딩스": ("001630", "00149354"), "경보제약": ("214390", "00101664")}
SHARE_FIELDS = {
    "IV.발행주식의총수(II-III)": "stock_issued",
    "V.자기주식수": "stock_total",
    "VI.유통주식수(IV-V)": "stock_circulating",
    "VII.자기주식보유비율": "stock_ratio",
}
HOLDING_END = re.compile(r"권리행사\s*가능기간은\s*" + DATE + r"\s*부터\s*" + DATE)
PLAN_END = re.compile(r"권리행사\s*가능기간\s*종료일\s*\([^)]{1,24}\)")
CLAIM_PERIOD = re.compile(r"(?P<start>시작일\s*" + DATE + r")\s*~\s*(?P<end>종료일\s*" + DATE + r")")
DEEMED_RATIO = re.compile(r"처분한 것으로 보며, 이에 따른 '[^']*자기주식 보유비율'은 (\d+(?:\.\d+)?)%\s*입니다\.")


def part(node, *, row=False):
    tree = node.getroottree()
    path = tree.getpath(node)
    position = {"kind": "html-row" if row else "html", "xpath": path}
    text = words(node)
    if row:
        position.update(table=tree.getpath(node.xpath("ancestor::table[1]")[0]),
                        cells=[tree.getpath(cell) for cell in node.xpath("./th | ./td")])
        text = " | ".join(row_cells(node))
    return Part(path, text, position)


def row_url(url, *texts):
    return url + "#:~:text=" + ",".join(quote(text, safe="").replace("-", "%2D") for text in texts)


def dated_table(table, period, heading=None):
    references = table.xpath("preceding-sibling::*[1][self::table]")
    if len(references) != 1:
        raise ValueError("treasury_table_context_missing")
    label = words(references[0])
    if dates(DATE, label) != [period] or "단위:주" not in normalized(label):
        raise ValueError("treasury_context_period_or_unit")
    headers = tuple(part(row, row=True) for row in table.xpath("./thead/tr"))
    if not headers:
        raise ValueError("treasury_headers_missing")
    return (*((part(heading),) if heading is not None else ()), part(references[0]), *headers)


def table_groups(root, spec, evidence):
    tables = root.xpath("/html/body/table")
    total = unique(table for table in tables if all(label in normalized(words(table)) for label in
                   ("자기주식수", "유통주식수", "자기주식보유비율")))
    if total is None:
        raise ValueError("treasury_total_table_missing")
    heading = unique(node for node in root.xpath("/html/body/p") if normalized(words(node)) == "4.주식의총수등")
    if heading is None:
        raise ValueError("treasury_section_heading_missing")
    table_context = dated_table(total, spec["periodEnd"], heading)
    total_rows = tuple(part(row, row=True) for row in total.xpath("./tbody/tr"))
    for row in total_rows:
        label = row.text.split(" | ", 1)[0]
        key = SHARE_FIELDS.get(normalized(label))
        if key:
            # The first CKD half-year report repeats this exact table label in a footnote with a different ratio.
            anchors = (label, row.text.split(" | ")[1]) if key == "stock_ratio" and words(root).count(label) > 1 else (label,)
            evidence[row.id] = [(key, row_url(spec["url"], *anchors))]
    if {key for proofs in evidence.values() for key, _ in proofs} != set(SHARE_FIELDS.values()):
        raise ValueError("treasury_stock_required_rows_missing")
    yield "share_totals", Group(table_context, total_rows)

    detailed = unique(table for table in tables if all(label in normalized(words(table)) for label in
                      ("보유수량", "취득목적", "주총승인일")))
    if detailed is None:
        return
    context = dated_table(detailed, spec["periodEnd"])
    holdings = []
    totals = []
    table_spans = [span for node in root.xpath("//tr[not(.//tr)]")
                   for cells in (row_cells(node),) for span in zip(cells, cells[1:], cells[2:])]
    for node in detailed.xpath("./tbody/tr"):
        cells = row_cells(node)
        if len(cells) >= 4 and cells[:2] == ("총계", "보통주") and re.fullmatch(r"\d[\d,]*", cells[2]) and re.fullmatch(r"\d+(?:\.\d+)?", cells[3]):
            total_entry = part(node, row=True)
            totals.append(total_entry)
            evidence[total_entry.id] = [("stock_detailed_total", row_url(spec["url"], "총계", cells[3]))]
            continue
        index = next((i for i, cell in enumerate(cells) if cell in {"직접보유", "기타 취득"}), -1)
        if index >= 0 and cells[index+1:index+2] == ("보통주",):
            entry = part(node, row=True)
            value, ratio, purpose = cells[index + 2:index + 5]
            # The same value and ratio occur in the next table's planning row as well.
            if table_spans.count((value, ratio, purpose)) != 1:
                raise ValueError("treasury_detail_anchor_ambiguous")
            key = "stock_direct" if "직접보유" in cells else "stock_other"
            holdings.append(entry)
            evidence[entry.id] = [(key, row_url(spec["url"], value, ratio) + ",-" + quote(purpose, safe=""))]
    if len(holdings) != 2:
        raise ValueError("treasury_holdings_rows_missing")
    yield "share_holdings", Group(context, tuple(holdings))
    if len(totals) == 1:
        yield "share_holdings", Group(context, tuple(totals))


def narrative_groups(root, spec, evidence):
    for node in root.xpath("/html/body/p"):
        text = words(node)
        compact = normalized(text)
        proofs = []
        if "나.자기주식해당사항없습니다" in compact:
            proofs.append(("stock_absent", ("나. 자기주식", "해당사항 없습니다.")))
        elif match := DEEMED_RATIO.search(text):
            proofs.append(("stock_deemed_ratio", (match[0],)))
        elif "자기주식보유현황기재를생략합니다" in compact:
            sentence = re.search(r"자기주식\s*보유현황\s*기재를\s*생략합니다\.", text)
            if sentence:
                proofs.append(("stock_omitted", (sentence[0],)))
        elif match := PLAN_END.search(text):
            proofs.append(("eb_plan_end", (match[0],)))
        elif "권리행사 가능기간은" in text and (match := HOLDING_END.search(text)):
            proofs.append(("eb_holding_end", (match[0],)))
        if "교환청구기간" in compact and (match := CLAIM_PERIOD.search(text)):
            proofs.append(("eb_claim_period", (match["start"],match["end"])))
        if proofs:
            entry = part(node)
            evidence[entry.id] = [(key, row_url(spec["url"], *anchor)) for key, anchor in proofs]
            yield "share_note", Group((), (entry,))


def chunks_for(spec, raw):
    period = date.fromisoformat(spec["periodEnd"])
    shares, _, issue = stock_count(decode(raw), period)
    if issue or shares is None:
        raise ValueError("treasury_stock_table_unverified")
    root = parse_html(raw)
    evidence = {}
    groups = [*table_groups(root, spec, evidence), *narrative_groups(root, spec, evidence)]
    for category, group in groups:
        parts = {item.id: item for item in (*group.context, *group.body)}
        # Particular narrative paragraphs contain related notes. Split by sentence and retain exact source spans.
        for fragments in structure_chunks([group], 640):
            locations = []
            verified = []
            texts = []
            for fragment in fragments:
                item = parts[fragment.part]
                text = item.text[fragment.start:fragment.end]
                reference = origin_id(spec["url"], spec["sha256"], fragment)
                locations.append({**item.location, "spanId": reference,
                                  "start": fragment.start, "end": fragment.end})
                texts.append(text)
                for key, url in evidence.get(item.id, ()):
                    if all(normalized(anchor) in normalized(text) for anchor in anchor_texts(url)):
                        verified.append({"field": key, "xpath": item.location["xpath"], "url": url})
            yield {**spec, "id": chunk_id(spec["url"], spec["sha256"], "treasury-structure-v1", fragments),
                   "title": spec["company"] + " " + spec["periodEnd"] + " " + spec["report"] + " · I.4. 주식의 총수 등",
                   "category": category, "text": "\n".join(texts), "locations": locations, "verifiedRows": verified}


def anchor_texts(url):
    from urllib.parse import unquote

    return [unquote(value.removeprefix("-")) for value in url.split("#:~:text=")[1].split(",")]


def build_corpus(specification, cache, refresh):
    checked = date.fromisoformat(specification["checkedThrough"]).isoformat()
    if refresh:
        cache.mkdir(parents=True, exist_ok=True)
    chunks = []
    receipts = set()
    for spec in specification["sources"]:
        receipt, period, company = spec["receipt"], spec["periodEnd"], spec["company"]
        if (receipt in receipts or not re.fullmatch(r"\d{14}", receipt)
                or ISSUERS.get(company) != (spec["stockCode"], spec["corporationCode"])
                or not re.fullmatch(r"[a-f0-9]{64}", spec["sha256"])
                or not period < spec["publishedOn"] <= checked
                or spec["version"] not in {"initial", "correction"}
                or spec["report"] != {"06-30": "반기보고서", "09-30": "분기보고서"}.get(period[5:])):
            raise ValueError("treasury_search_source_identity")
        main_path = cache / (receipt + "-main.html")
        main = fetch(report_url(receipt)) if refresh else main_path.read_bytes()
        versions, _, _ = read_listing(main, receipt, company, spec["report"])
        if (versions[receipt].isoformat() != spec["publishedOn"]
                or (spec["version"] == "initial") != (receipt == min(versions))):
            raise ValueError("treasury_search_version_identity")
        sections = [viewer_url(node) for node in nodes(decode(main)) if node["rcpNo"] == receipt
                    and normalized(node["text"]) == "4.주식의총수등"]
        if sections != [spec["url"]]:
            raise ValueError("treasury_search_section_identity")
        body_path = cache / (receipt + "-stock.html")
        raw = fetch(spec["url"]) if refresh else body_path.read_bytes()
        if digest(raw) != spec["sha256"]:
            raise ValueError("treasury_search_section_changed")
        chunks.extend(chunks_for(spec, raw))
        if refresh:
            main_path.write_bytes(main)
            body_path.write_bytes(raw)
        receipts.add(receipt)
    if len({chunk["id"] for chunk in chunks}) != len(chunks):
        raise ValueError("duplicate_treasury_search_chunk")
    return {"schemaVersion": 1, "kind": "public-treasury", "checkedThrough": checked, "chunks": chunks}


def exercise_rows(corpus):
    filings = {}
    for chunk in corpus["chunks"]:
        record = filings.setdefault(chunk["receipt"], {
            **{key: chunk[key] for key in ("company", "receipt", "publishedOn", "periodEnd", "version")}, "rows": {},
        })
        for row in chunk["verifiedRows"]:
            if row["field"] not in {"eb_holding_end", "eb_plan_end"}:
                continue
            excerpt, = anchor_texts(row["url"])
            candidates = dates(DATE, excerpt)
            expected = 2 if row["field"] == "eb_holding_end" else 1
            if len(candidates) != expected or row["field"] in record["rows"]:
                raise ValueError("treasury_ambiguous_exercise_dates")
            record["rows"][row["field"]] = {**row, "date": candidates[-1], "excerpt": excerpt}
    return {"checkedThrough": corpus["checkedThrough"], "filings": list(filings.values())}


def ratio_rows(corpus):
    fields = {"stock_ratio", "stock_deemed_ratio", "stock_omitted"}
    filings = {}
    for chunk in corpus["chunks"]:
        lines = {location["xpath"]: part for location, part in zip(chunk["locations"], chunk["text"].splitlines(), strict=True)}
        for row in chunk["verifiedRows"]:
            field = row["field"]
            if field not in fields:
                continue
            filing = filings.setdefault(chunk["receipt"], {**{key: chunk[key] for key in
                ("company", "receipt", "publishedOn", "periodEnd", "version")}, "sha256": chunk["sha256"], "rows": {}})
            excerpt = lines[row["xpath"]]
            if field == "stock_ratio":
                label, common, preferred, value, *_ = excerpt.split(" | ")
                if value != "-" and not re.fullmatch(r"\d+(?:\.\d+)?", value):
                    raise ValueError("treasury_ratio_invalid_value")
                excerpt = f"(단위: 주, %)\n구분 | 보통주 | 종류주 | 합계\n{label} | {common} | {preferred} | {value}"
            else:
                excerpt, = anchor_texts(row["url"])
                value = DEEMED_RATIO.fullmatch(excerpt)[1] if field == "stock_deemed_ratio" else ""
            if field in filing["rows"]:
                raise ValueError("treasury_ratio_ambiguous_row")
            filing["rows"][field] = {**row, "value": value, "excerpt": excerpt}
    return {"checkedThrough": corpus["checkedThrough"], "filings": list(filings.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--exercise-rows", type=local_path)
    parser.add_argument("--ratio-rows", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    corpus = build_corpus(manifest, args.cache, args.refresh)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    write_json(args.output, corpus)
    if args.exercise_rows:
        args.exercise_rows.parent.mkdir(parents=True, exist_ok=True)
        write_json(args.exercise_rows, exercise_rows(corpus))
    if args.ratio_rows:
        args.ratio_rows.parent.mkdir(parents=True, exist_ok=True)
        write_json(args.ratio_rows, ratio_rows(corpus))
    print(f"Verified {len(manifest['sources'])} filing sections and {len(corpus['chunks'])} public treasury chunks")


if __name__ == "__main__":
    main()
