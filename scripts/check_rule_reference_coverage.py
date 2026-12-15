"""Check current public rule references that use a different search path."""
from argparse import ArgumentParser
from datetime import date, datetime
from hashlib import sha256
import json
import re

from ai_analyzer import hwp_text
from check_electronic_agm_guide import check_guide
from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import BOARDS, CollectionError, KST, ROOT, decode, fetch, parse_board
from disclosure_revision_review import parse_html, words

MOJ_FOLLOWUP = "https://www.moj.go.kr/bbs/moj/182/613279/artclView.do"
MOJ_FOLLOWUP_PDF = "https://www.moj.go.kr/bbs/moj/182/503255/download.do"


def biotech_reference(cache, through):
    _, board, _ = BOARDS["caution"]
    expected = json.loads((ROOT / "research/priority-case-pack-v2.json").read_text(encoding="utf-8"))
    rows = expected["sources"]
    notice, original = (next(row for row in rows if row["id"] == code) for code in ("bio-notice-0828","bio-0828"))
    listing = fetch(board,allowed={"dart.fss.or.kr"})
    candidates = [row for row in parse_board(decode(listing),"caution")
                  if re.search(r"제약.+바이오.*공시.*모범사례",row["title"]) and row["date"] <= through]
    current = max(candidates,key=lambda row:(row["date"],int(row["id"].split("-")[-1])),default=None)
    if not current:
        raise ValueError("fss_biotech_guide_not_located")
    if current["url"] != notice["url"]:
        return {"state":"pending","noticeUrl":current["url"],"publishedOn":current["date"]}
    detail = fetch(notice["url"],allowed={"dart.fss.or.kr"})
    root = parse_html(detail)
    path = re.search(r"atchFileId=([a-f0-9]{32})&fileSn=(\d+)$",original["url"])
    files = root.xpath('//a[contains(@onclick,"getFSSFileUrl")]/@onclick')
    attested = any(re.search(r"getFSSFileUrl\('" + path[1] + r"'\s*,\s*'" + path[2] + r"\s*'\)",value) for value in files)
    if not attested or not any(item["url"] == original["url"] for item in current["attachments"]) or (
            "향후 공시 업무에 참고" not in words(root)):
        raise ValueError("fss_biotech_guide_notice_unverified")
    raw = fetch(original["url"],allowed={"www.fss.or.kr"})
    if sha256(raw).hexdigest() != original["sha256"]:
        raise ValueError("fss_biotech_guide_attachment_changed")
    extracted = re.sub(r"\s+", "", hwp_text(raw))
    scope = json.loads((ROOT / "research/fss-bio-hwp-search-sources.json").read_text(encoding="utf-8"))
    anchors = [anchor["text"] for anchor in original["anchors"]]
    anchors.extend(phrase for row in scope["regions"] for phrase in row["anchors"])
    if any(re.sub(r"\s+", "", anchor) not in extracted for anchor in anchors):
        raise ValueError("fss_biotech_guide_text_unverified")
    (cache / "fss-caution-list.html").write_bytes(listing)
    (cache / "fss-bio-449.hwp").write_bytes(raw)
    return {"state":"original_verified", "noticeUrl":notice["url"], "originalUrl":original["url"],
            "publishedOn":current["date"], "sha256":original["sha256"]}


def electronic_reference(cache, through):
    source = json.loads((ROOT / "src/electronic-agm-guide.json").read_text(encoding="utf-8"))
    if source["announcedOn"] > through:
        raise ValueError("moj_electronic_guide_not_available_at_cutoff")
    check_guide(source,cache,True)
    item = {"state":"original_verified", "noticeUrl":source["announcement"]["url"],
            "originalUrl":source["guide"]["url"], "publishedOn":source["announcedOn"],
            "sha256":source["guide"]["sha256"], "lawEffectiveOn":source["effectiveOn"]}
    if through < "2026-12-15":
        return item
    try:
        raw = fetch(MOJ_FOLLOWUP,allowed={"www.moj.go.kr","moj.go.kr"})
        root = parse_html(raw)
        detail = words(root)
        path = MOJ_FOLLOWUP_PDF.removeprefix("https://www.moj.go.kr")
        if "2026.12.15" not in detail or "시범주주총회" not in detail or not root.xpath("//a[@href=$path]",path=path):
            raise ValueError("moj_electronic_rehearsal_unverified")
        (cache / "moj-2026-12-15-rehearsal.html").write_bytes(raw)
        item["followup"] = {"publishedOn":"2026-12-15","url":MOJ_FOLLOWUP,"kind":"시범 주주총회 안내"}
    except (CollectionError, ValueError):
        item["followupUnverified"] = True
    return item


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache",required=True,type=local_path)
    parser.add_argument("--output",required=True,type=local_path)
    parser.add_argument("--through",type=date.fromisoformat,default=datetime.now(KST).date())
    args = parser.parse_args()
    if args.through > datetime.now(KST).date():
        parser.error("--through must be a past or current date in Korea")
    args.cache.mkdir(parents=True,exist_ok=True)
    through = args.through.isoformat()
    results = {}
    for key, check in (("fss-bio",biotech_reference),("moj-electronic",electronic_reference)):
        try:
            results[key] = check(args.cache,through)
        except (CollectionError, OSError, ValueError, RuntimeError) as error:
            results[key] = {"state":"source_failed"}
            print(f"{key}: {error}")
    publish({"checkedThrough":through,"checkedAt":datetime.now(KST).isoformat(timespec="seconds"),"sources":results},args.output)
    print(", ".join(f"{key}: {row['state']}" for key,row in results.items()))


if __name__ == "__main__":
    main()
