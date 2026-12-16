"""Index reviewed FSS article excerpts by edition and physical PDF page."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path

from check_form_revisions import MANIFEST, clause_lines, document_lines, pdf_page_geometry, printed_headings, publish
from check_rag_parsing import local_path
from disclosure_chunks import Fragment, Group, Part, chunk_id, origin_id, structure_chunks


ARTICLES = {
    "1-1-6": ("정정신고서 작성의 일반원칙", "정정대상 공시서류 최초제출일 정정사유 정정 전후 대비표 자진정정"),
    "2-1-3": ("공모가격 결정", "IPO 사전수요조사 코너스톤 투자자"),
    "3-4-2": ("자기주식", "자사주 취득 처분 소각 보유 미교환 교환사채"),
    "4-2-10": ("경영상의 주요 계약 등", "기술이전 기술도입 계약상대방 계약금액 비경상 계약 연구 제휴"),
    "4-2-11": ("연구개발활동", "연구개발비 정부보조금 매출액 비율 신약개발 담당조직 기준연도"),
    "7-1-1": ("이사회 구성 개요", "독립이사 사외이사 선임 해임 중도퇴임 의장 대표이사 겸직"),
    "7-1-2": ("이사회 중요 의결사항 등", "이사의 자기거래 경업 겸업 승인 참석 찬반 가결 부결 보류"),
    "7-1-3": ("이사회 내 위원회", "위원회별 소속 이사 설치목적 권한 위원회 활동 가결여부 출석률 찬반"),
    "7-2-1": ("감사위원회", "감사위원 독립성 회계 재무 전문가 유형 교육실시현황 지원조직 직원수"),
    "7-3-6": ("주주총회 의사록 요약", "주총 회의록 가결 부결 안건 표결"),
    "8-1-1": ("최대주주 및 그 특수관계인의 주식소유 현황", "기초 기말 주식수 지분율 관계 변동원인 주주간 계약"),
    "8-1-2": ("최대주주 변동현황", "최대주주 지분율 주식양수도 변동원인 인수조건 인수자금 조달방법"),
    "8-1-3": ("주식의 분포", "5% 이상 주주 우리사주조합 소액주주 총발행주식수 결산일 대량보유상황보고 보유현황"),
    "8-1-5": ("주가 및 주식거래실적", "최근 6개월 월별 최고 최저 평균 주가 종가 일거래량 월간거래량 해외 증권예탁증권 환율 원화"),
    "9-2-1": ("이사·감사의 보수 현황 등", "임원 보수 개인별 공시 이사 감사 급여"),
    "10-1-1": ("대주주 등에 대한 신용공여 등", "특수관계인 대여 담보 보증 신용위험 거래상대방 기초 기말 잔액 3억원 이사회 승인"),
    "12-2-1": ("합병 등의 가액 및 비율", "공정가액 합병비율 산출근거 주식가격 자산가치 수익가치"),
    "12-2-3": ("합병 자산가치", "주당순자산가치 자산부채 순자산 발행주식 기준일 단위"),
    "12-2-4": ("합병 수익가치", "현금흐름할인모형 DCF 배당할인모형 영업현금흐름 추정"),
    "12-2-5": ("기타 평가가치", "주식가격 자산가격 수익가치 기타 산정방식"),
    "12-2-6": ("합병 등 가액에 대한 외부평가", "외부평가기관 거래조건 합병비율 예측치 실적치"),
    "12-6-2": ("주식매수청구권에 대한 외부평가", "매수가격 평가의견서 독립성"),
    "12-10-1": ("이사회 의견서 기재사항", "이사회결의 기대효과 일반주주 이해상충"),
    "12-11-1": ("특수관계인과의 이해관계", "임원 보상 거래금액 합병 전후 보유 주식수 지분율"),
}


def reviewed_tables(document, specs):
    regions = {(spec["page"], tuple(spec.get("clip", ()))) for spec in specs}
    pages = {(page, clip): document[page-1].find_tables(strategy="lines", clip=clip or None) for page, clip in regions}
    for spec in specs:
        page = spec["page"]
        tables = pages[page, tuple(spec.get("clip", ()))].tables
        if spec["table"] >= len(tables):
            raise ValueError(f"form_table_missing: {page} table {spec['table']}")
        table = tables[spec["table"]]
        extracted = table.extract()
        # Line-based table extraction can miss text in vertically merged cells.
        cells = "".join("".join((cell or "").split()) for row in extracted for cell in row)
        region_text = document[page-1].get_textbox(table.bbox)
        if spec["marker"] not in cells and spec["marker"] not in "".join(region_text.split()):
            raise ValueError(f"form_table_header_changed: {page} table {spec['table']}")
        if headers := spec.get("headers"):
            compact = lambda rows: [["".join((cell or "").split()) for cell in row] for row in rows]
            if compact(extracted[:len(headers)]) != compact(headers):
                raise ValueError(f"form_table_columns_changed: {page} table {spec['table']}")
        left,top,right,bottom = table.bbox
        if "unit" in spec:
            unit = spec["unit"]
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
        text = "표 원문 · " + spec.get("label", spec["marker"])
        if headers := spec.get("headers"):
            text += " · 열 제목 " + " / ".join(" | ".join(cell for cell in row if cell) for row in headers)
        if "unit" in spec:
            text += " · 단위 " + (spec["unit"] or "원문 입력란")
        place = Fragment(f"{page}:table:{spec['table']}",0,len(text))
        yield {"id":chunk_id(source["url"],source["sha256"],"fss-article-table-v1",(place,)),
               "documentId":version["id"],"article":code,"sectionDigest":expected["textSha256"],
               "publishedOn":version["publishedOn"],"effectiveOn":version["effectiveOn"],
               "title":f"기업공시서식 작성기준 제{code}조 · {title}","retrievalContext":synonyms,
               "text":text,"sourceUrl":source["url"],"sha256":source["sha256"],"page":page,"kind":"pdf-table",
               **({"tableLabel":spec["label"]} if "label" in spec else {}),
               **({"tableUnit":spec["unit"]} if "unit" in spec else {}),
               **({"tableHeaders":headers} if headers else {}),
               "pdf":{**geometry[page][0],"boxes":[rectangle]},"locations":[]}


def table_specs(manifest, spec, code, article_page):
    yield from spec.get("tables",{}).get(code,())
    for row in manifest.get("relativeTables",{}).get(code,()):
        if row.get("from", "") <= spec["effectiveOn"] < row.get("before", "9999-12-31"):
            yield {**row, "page": article_page + row["offset"]}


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
                positions = list(table_specs(manifest, spec, code, lines[0][0]))
                tables = list(reviewed_tables(document, positions))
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
