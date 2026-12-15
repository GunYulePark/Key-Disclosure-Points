"""Index reviewed FSS article excerpts by edition and physical PDF page."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path

from check_form_revisions import MANIFEST, clause_lines, document_lines, printed_headings, publish
from check_rag_parsing import local_path
from disclosure_chunks import Fragment, Group, Part, chunk_id, origin_id, structure_chunks


ARTICLES = {
    "2-1-3": ("공모가격 결정", "IPO 사전수요조사 코너스톤 투자자"),
    "3-4-2": ("자기주식", "자사주 취득 처분 소각 보유 미교환 교환사채"),
    "7-3-6": ("주주총회 의사록 요약", "주총 회의록 가결 부결 안건 표결"),
    "9-2-1": ("이사·감사의 보수 현황 등", "임원 보수 개인별 공시 이사 감사 급여"),
    "12-2-1": ("합병 등의 가액 및 비율", "공정가액 합병비율 산출근거 주식가격 자산가치 수익가치"),
    "12-2-3": ("합병 자산가치", "주당순자산가치 자산부채 순자산 발행주식 기준일 단위"),
    "12-2-4": ("합병 수익가치", "현금흐름할인모형 DCF 배당할인모형 영업현금흐름 추정"),
    "12-2-5": ("기타 평가가치", "주식가격 자산가격 수익가치 기타 산정방식"),
    "12-2-6": ("합병 등 가액에 대한 외부평가", "외부평가기관 거래조건 합병비율 예측치 실적치"),
    "12-6-2": ("주식매수청구권에 대한 외부평가", "매수가격 평가의견서 독립성"),
    "12-10-1": ("이사회 의견서 기재사항", "이사회결의 기대효과 일반주주 이해상충"),
    "12-11-1": ("특수관계인과의 이해관계", "임원 보상 거래금액 합병 전후 보유 주식수 지분율"),
}


def pdf_page_geometry(page, count):
    """Align native text to PDF drawing boxes only when the full character order matches."""
    native = page.get_text().splitlines()
    spans = [
        ("".join("".join(span["text"].split()) for span in line["spans"]), line["bbox"])
        for block in page.get_text("dict", flags=0)["blocks"] if block["type"] == 0
        for line in block["lines"]
    ]
    native_compact = ["".join(line.split()) for line in native]
    positions = {}
    # Some page extraction modes split a single visible line across several PDF spans.
    if "".join(native_compact) == "".join(text for text, _ in spans):
        geometry = []
        offset = 0
        for text, box in spans:
            if text:
                geometry.append((offset, offset + len(text), [round(value, 3) for value in box]))
                offset += len(text)
        offset = 0
        for index, text in enumerate(native_compact, 1):
            end = offset + len(text)
            if text:
                positions[index] = [box for start, stop, box in geometry if start < end and stop > offset]
            offset = end
    return {"pageCount": count, "width": page.cropbox.width, "height": page.cropbox.height}, positions


def reviewed_tables(document, specs):
    pages = {page:document[page-1].find_tables(strategy="lines") for page in {spec["page"] for spec in specs}}
    for spec in specs:
        page = spec["page"]
        tables = pages[page].tables
        if spec["table"] >= len(tables):
            raise ValueError(f"form_table_missing: {page} table {spec['table']}")
        table = tables[spec["table"]]
        text = "".join("".join((cell or "").split()) for row in table.extract() for cell in row)
        if spec["marker"] not in text:
            raise ValueError(f"form_table_header_changed: {page} table {spec['table']}")
        left,top,right,bottom = table.bbox
        if unit := spec.get("unit"):
            caption = "(단위:" + "".join(unit.split()) + ")"
            labels = [line["bbox"] for block in document[page-1].get_text("dict")["blocks"] for line in block.get("lines",())
                      if 0 <= top-line["bbox"][3] <= 20 and
                      "".join("".join(span["text"].split()) for span in line["spans"])==caption]
            if len(labels) != 1:
                raise ValueError(f"form_table_unit_not_linked: {page} table {spec['table']}")
            top = labels[0][1]
        yield spec, tuple(round(value,3) for value in (left,top,right,bottom))


def inside_table(box, region):
    x = (box[0]+box[2])/2
    y = (box[1]+box[3])/2
    return region[0] <= x <= region[2] and region[1] <= y <= region[3]


def article_chunks(version, code, section, lines, geometry, tables=()):
    expected = version["sections"][code]
    title, synonyms = ARTICLES[code]
    # Compare all characters in the verified section using the same normalization as the audit.
    flat = "".join("".join(text.split()) for _, _, text in lines)
    if section != expected["title"] or lines[0][0] != expected["page"] or lines[-1][0] != expected["endPage"] or (
            sha256(flat.encode()).hexdigest() != expected["textSha256"]):
        raise ValueError(f"form_search_article_changed: {version['id']} {code}")
    source = version["files"]["text"]
    parts = {}
    for page, number, text in lines:
        regions = [box for spec,box in tables if spec["page"] == page]
        if regions and any(inside_table(box, region) for box in geometry[page][1].get(number,()) for region in regions):
            continue
        identifier = f"{page}:{number}"
        parts[identifier] = Part(identifier, text, {"kind": "pdf", "page": page, "line": number})
    for page in sorted({part.location["page"] for part in parts.values()}):
        body = tuple(part for part in parts.values() if part.location["page"] == page)
        dimensions, positions = geometry[page]
        for fragments in structure_chunks([Group((), body)], 820):
            boxes = [box for fragment in fragments if fragment == parts[fragment.part].whole()
                     for box in positions.get(parts[fragment.part].location["line"], ())]
            unique_boxes = list(dict.fromkeys(tuple(box) for box in boxes))
            yield {
                "id": chunk_id(source["url"], source["sha256"], "fss-article-page-v1", fragments),
                "documentId": version["id"], "article": code, "sectionDigest": expected["textSha256"],
                "publishedOn": version["publishedOn"], "effectiveOn": version["effectiveOn"],
                "title": f"기업공시서식 작성기준 제{code}조 · {title}",
                "retrievalContext": synonyms, "text": "\n".join(parts[f.part].text[f.start:f.end] for f in fragments),
                "sourceUrl": source["url"], "sha256": source["sha256"], "page": page,
                "pdf": {**dimensions, "boxes": unique_boxes},
                "locations": [{**parts[f.part].location, "spanId": origin_id(source["url"], source["sha256"], f),
                               "start": f.start, "end": f.end} for f in fragments],
            }
    for spec,rectangle in tables:
        page = spec["page"]
        text = "표 원문 · " + spec["marker"]
        if unit := spec.get("unit"):
            text += " · 단위 " + unit
        place = Fragment(f"{page}:table:{spec['table']}",0,len(text))
        yield {"id":chunk_id(source["url"],source["sha256"],"fss-article-table-v1",(place,)),
               "documentId":version["id"],"article":code,"sectionDigest":expected["textSha256"],
               "publishedOn":version["publishedOn"],"effectiveOn":version["effectiveOn"],
               "title":f"기업공시서식 작성기준 제{code}조 · {title}","retrievalContext":synonyms,
               "text":text,"sourceUrl":source["url"],"sha256":source["sha256"],"page":page,"kind":"pdf-table",
               **({"tableUnit":unit} if unit else {}),
               "pdf":{**geometry[page][0],"boxes":[rectangle]},"locations":[]}


def build_corpus(snapshot, cache: Path, manifest):
    import pymupdf

    if snapshot.get("lastFailure") and snapshot["lastFailure"]["requestedThrough"] >= snapshot["checkedThrough"]:
        raise ValueError("form_search_requires_successful_source_check")
    specs = {row["notice"]: row for row in manifest["versions"] if row["publishedOn"] <= snapshot["checkedThrough"]}
    if set(specs) != {row["id"] for row in snapshot["versions"]}:
        raise ValueError("form_search_snapshot_scope")
    chunks = []
    editions = []
    for version in snapshot["versions"]:
        spec = specs[version["id"]]
        if any(spec[key] != version[key] for key in ("publishedOn", "effectiveOn")):
            raise ValueError("form_search_edition_dates")
        raw = (cache / f"{version['id']}-4.pdf").read_bytes()
        digest = sha256(raw).hexdigest()
        if digest != version["files"]["text"]["sha256"] or not any(
                attachment["number"] == 4 and attachment["sha256"] == digest for attachment in spec["attachments"]):
            raise ValueError("form_search_original_changed")
        native_lines = document_lines(raw)
        headings = printed_headings(native_lines)
        if version.get("headings") not in (None, headings) or spec["headingCount"] != len(headings):
            raise ValueError("form_search_headings_changed")
        sections = clause_lines(raw, version["sections"], lines=native_lines)
        pages = {page for _, lines in sections.values() for page, _, _ in lines}
        with pymupdf.open(stream=raw, filetype="pdf") as document:
            geometry = {number: pdf_page_geometry(document[number - 1], len(document)) for number in pages}
            for code, (title, lines) in sections.items():
                tables = list(reviewed_tables(document, spec.get("tables",{}).get(code,())))
                if any(not lines[0][0] <= row["page"] <= lines[-1][0] or not geometry[row["page"]][1] for row,_ in tables):
                    raise ValueError(f"form_table_not_in_article: {code}")
                chunks.extend(article_chunks(version, code, title, lines, geometry, tables))
        editions.append({
            "id": version["id"], "publishedOn": version["publishedOn"], "effectiveOn": version["effectiveOn"],
            "noticeUrl": version["url"], "pdfUrl": version["files"]["text"]["url"], "sha256": digest,"headings":headings,
            "articles": {code: {"page": version["sections"][code]["page"],
                                "endPage": version["sections"][code]["endPage"],
                                "digest": version["sections"][code]["textSha256"],
                                "introduced":version["sections"][code]["change"]=="introduced"} for code in sections},
        })
    if not chunks or len({chunk["id"] for chunk in chunks}) != len(chunks):
        raise ValueError("form_search_empty_or_duplicate_chunk")
    return {"schemaVersion": 1, "kind": "fss-reviewed-clauses", "checkedThrough": snapshot["checkedThrough"],
            "editions": editions, "pending": snapshot["pending"], "chunks": chunks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=local_path, required=True)
    parser.add_argument("--cache", type=local_path, required=True)
    parser.add_argument("--output", type=local_path, required=True)
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    result = build_corpus(json.loads(args.snapshot.read_text(encoding="utf-8")), args.cache, manifest)
    publish(result, args.output)
    print(f"Prepared {len(result['chunks'])} page excerpts across {len(result['editions'])} FSS editions")


if __name__ == "__main__":
    main()
