"""Track DART filing links. A link never changes the reviewed court outcome."""
import re
from html.parser import HTMLParser


DART = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
FAMILY_TITLE = "주요사항보고서(영업정지)"
VERSION = re.compile(
    r"(?P<date>\d{4}\.\d{2}\.\d{2})\s*(?:\[정정\]\s*)?주요사항보고서\(영업정지\)"
)
PERIOD = re.compile(r"(?:사업|반기|분기)보고서\s*\((\d{4}\.\d{2})\)")
CORRECTION = re.compile(r"^\[(?:기재정정|첨부정정|첨부추가)\]\s*")
LEGAL_NOTICE = re.compile(r"영업정지|품목허가\s*취소|집행정지|소송\s*등의\s*(?:제기|신청|판결|결정)")


class FamilyMenu(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.options = []
        self.menus = 0
        self.in_family = False
        self.option = None

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "select" and attrs.get("id") == "family":
            self.menus += 1
            self.in_family = True
        elif tag == "option" and self.in_family:
            self.option = (attrs, [])

    def handle_data(self, data):
        if self.option is not None:
            self.option[1].append(data)

    def handle_endtag(self, tag):
        if tag == "option" and self.option is not None:
            self.options.append(self.option)
            self.option = None
        elif tag == "select":
            self.in_family = False


def parse_family(document, track):
    title = re.search(r"<title>\s*([^<]+)\s*</title>", document, re.IGNORECASE)
    if not title or not title[1].startswith(track["company"] + "/" + FAMILY_TITLE + "/"):
        raise ValueError("DART report identity could not be verified")
    menu = FamilyMenu()
    menu.feed(document)
    menu.close()
    versions, selected = {}, []
    for attrs, label in menu.options:
        if attrs.get("value") == "null":
            continue
        value = re.fullmatch(r"rcpNo=(\d{14})", attrs.get("value") or "")
        match = VERSION.fullmatch(" ".join("".join(label).split()))
        if not value or not match:
            raise ValueError("Unexpected DART filing family entry")
        receipt = value[1]
        date = match["date"].replace(".", "-")
        if receipt in versions or receipt[:8] != date.replace("-", ""):
            raise ValueError("DART receipt and date do not agree")
        versions[receipt] = date
        if "selected" in attrs:
            selected.append(receipt)
    if (menu.menus != 1 or selected != [track["reviewedNotice"]] or not versions
            or min(versions) != track["familyOriginal"]):
        raise ValueError("DART filing family could not be established")
    return versions


def candidate(filing, kind):
    return {
        "receipt_no": filing["receipt_no"], "company_id": filing["company_id"],
        "received_date": filing["received_date"], "title": filing["title"], "kind": kind,
    }


def collect_followups(cases, filings, sources, prior, stamp, read_html):
    by_case = {}
    for case in cases:
        previous = prior.get(case["id"], {})
        by_company = {}
        results = []
        for track in case["tracks"]:
            company = track["companyId"]
            old = previous.get("sources", {}).get(company, {})
            family = old.get("family", {}) if old.get("anchor") == track["reviewedNotice"] else {}
            family_checked = old.get("familyCheckedAt") if family else None
            try:
                observed = parse_family(read_html(DART + track["reviewedNotice"]), track)
                if not set(family) <= observed.keys():
                    raise ValueError("Previously verified DART receipt missing")
                family, family_status, family_checked = observed, "ok", stamp
            except (ValueError, OSError):
                family_status = "unavailable"
            listed = sources.get("filings-" + company, {})
            by_company[company] = {
                "anchor": track["reviewedNotice"], "family": family,
                "familyStatus": family_status, "familyCheckedAt": family_checked,
                "listStatus": listed.get("status", "unavailable"),
                "listCheckedAt": listed.get("lastSuccessAt"),
            }
            company_filings = {f["receipt_no"]: f for f in filings if f["company_id"] == company}
            for receipt, date in family.items():
                if receipt > track["reviewedNotice"] and receipt not in company_filings:
                    company_filings[receipt] = {
                        "company_id": company, "receipt_no": receipt, "received_date": date,
                        "title": "[정정]" + FAMILY_TITLE, "remarks": "",
                    }
            for receipt, filing in company_filings.items():
                if "철" in filing["remarks"] or filing["title"].startswith("[철회]"):
                    continue
                title = CORRECTION.sub("", filing["title"])
                report = PERIOD.fullmatch(title)
                if receipt in family and receipt > track["reviewedNotice"]:
                    results.append(candidate(filing, "family_revision"))
                elif report and receipt > track["reviewedReport"] and report[1] >= track["reportPeriod"]:
                    results.append(candidate(filing, "period_report"))
                elif not report and receipt > track["reviewedNotice"] and LEGAL_NOTICE.search(title):
                    results.append(candidate(filing, "legal_notice"))
        by_case[case["id"]] = {
            "sources": by_company, "candidates": sorted(results, key=lambda f: f["receipt_no"], reverse=True),
        }
    return by_case
