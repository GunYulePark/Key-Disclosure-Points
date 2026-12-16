import json
from datetime import date
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from collector import CollectionError
from check_kyongbo_facility_funding import verify_agency
from check_form_revisions import refresh_review
from disclosure_revision_review import parse_html
from prepare_public_event_evidence import build_snapshot, director_career_lines


class PublicEventRecoveryTest(unittest.TestCase):
    def test_director_career_lines_keep_role_markers_and_titles_together(self):
        root = parse_html(b"<html><body><p>- <span>(current)</span><span>Lab Director</span>"
                          b"<br><span>- (former) Dean<br>- </span><span>(former)</span>Professor</p></body></html>")
        paragraph, = root.xpath("//p")
        self.assertEqual(director_career_lines(paragraph),
                         ["- (current)Lab Director", "- (former) Dean", "- (former)Professor"])

    def test_form_refresh_retains_the_last_verified_documents_after_an_official_source_failure(self):
        before = {"checkedThrough":"2026-12-12","versions":[{"id":"prior"}],"pending":[]}
        after = {**before,"checkedThrough":"2026-12-14"}
        with TemporaryDirectory() as directory:
            cache = Path(directory)
            target = cache / "snapshot.json"
            target.write_text(json.dumps(before),encoding="utf-8")
            with patch("check_form_revisions.fetch",side_effect=CollectionError("official_source_unavailable")):
                with self.assertRaisesRegex(CollectionError,"official_source_unavailable"):
                    refresh_review(cache,target,date(2026,12,14),True)
            pending = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(pending["versions"],before["versions"])
            self.assertEqual(pending["checkedThrough"],before["checkedThrough"])
            self.assertEqual(pending["lastFailure"]["requestedThrough"],"2026-12-14")
            self.assertEqual(pending["lastFailure"]["reason"],"source_unavailable")
            with (patch("check_form_revisions.fetch",return_value=b"listing"), patch("check_form_revisions.parse_board"),
                  patch("check_form_revisions.build_review",return_value=after)):
                refresh_review(cache,target,date(2026,12,14),True)
            restored = json.loads(target.read_text(encoding="utf-8"))
            self.assertRegex(restored.pop("checkedAt"),r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$")
            self.assertEqual(restored,{"checkedThrough":"2026-12-14","versions":[{"id":"prior"}],"pending":[]})

    def test_funding_republication_is_used_when_only_the_fsc_endpoint_is_unavailable(self):
        root = Path(__file__).resolve().parents[1]
        agency = json.loads((root / 'src/kyongbo-facility-funding.json').read_text(encoding='utf-8'))['agency']

        def read(cache, name, url, host, refresh):
            if host == 'www.fsc.go.kr':
                raise CollectionError('official_source_unavailable')
            return cache / name

        with (TemporaryDirectory() as directory, patch('check_kyongbo_facility_funding.read_source', side_effect=read),
              patch('check_kyongbo_facility_funding.verify_republication') as republished,
              patch('check_kyongbo_facility_funding.verify_notice_pdf') as pdf):
            cache = Path(directory)
            self.assertEqual(verify_agency(cache,agency,False),'korea')
            self.assertEqual([call.args[1] for call in republished.call_args_list],['motir-172135','korea-156775847'])
            pdf.assert_any_call(cache / 'korea-156775847.pdf', agency['pdf'])

        with (TemporaryDirectory() as directory, patch('check_kyongbo_facility_funding.read_source', side_effect=read),
              patch('check_kyongbo_facility_funding.verify_republication', side_effect=[None,ValueError('changed_paragraph')]),
              patch('check_kyongbo_facility_funding.verify_notice_pdf')):
            with self.assertRaisesRegex(ValueError,'changed_paragraph'):
                verify_agency(Path(directory),agency,False)

    def test_restore_can_resume_after_a_later_viewer_fails(self):
        receipts = ["20260326000001", "20260326000002"]
        sources = {}
        filings = []
        for number, text in zip(receipts, ("첫째 공시의 원문", "둘째 공시의 원문"), strict=True):
            main = f'<html><head><title>종근당/기업가치제고계획/</title></head><body><script>viewDoc("{number}","123","0","0","0","HTML");</script></body></html>'
            body = f"<html><body><table><tbody><tr><td>{text}</td></tr></tbody></table></body></html>".encode()
            digest = sha256(body).hexdigest()
            sources[number] = main.encode(), body
            filings.append({"receipt": number, "issuer": "ckd", "subject": "ckd", "topic": "value_plan",
                            "title": "기업가치제고계획", "titleIncludes": ["기업가치제고계획"], "documents": [{
                                "url": f"https://dart.fss.or.kr/report/viewer.do?rcpNo={number}&dcmNo=123&eleId=0&offset=0&length=0&dtd=HTML",
                                "sha256": digest, "fields": {"objectives": {"label": "목표", "anchor": [text],
                                    "xpath": "/html/body/table/tbody/tr"}}}]})
        manifest = {"schemaVersion": 1, "checkedThrough": "2026-03-26", "filings": filings}
        calls = []
        unavailable = True

        def fetch(url, *, allowed):
            number, = parse_qs(urlsplit(url).query)["rcpNo"]
            viewer = "/report/viewer.do" in url
            calls.append((number, viewer))
            if unavailable and viewer and number == receipts[1]:
                raise CollectionError("official_source_unavailable")
            return sources[number][int(viewer)]

        with TemporaryDirectory() as directory, patch("prepare_public_event_evidence.fetch", fetch), patch("prepare_public_event_evidence.sleep"):
            cache = Path(directory)
            with self.assertRaisesRegex(CollectionError, f"event_original_unavailable: {receipts[1]}"):
                build_snapshot(manifest, cache, restore=True)
            self.assertEqual((cache / f"{receipts[0]}-main.html").read_bytes(), sources[receipts[0]][0])
            self.assertEqual((cache / f"{filings[0]['documents'][0]['sha256']}.html").read_bytes(), sources[receipts[0]][1])
            self.assertFalse((cache / f"{receipts[1]}-main.html").exists())
            self.assertEqual(calls.count((receipts[1], True)), 3)
            calls.clear()
            unavailable = False
            snapshot = build_snapshot(manifest, cache, restore=True)
            self.assertEqual(calls, [(receipts[1], False), (receipts[1], True)])
            self.assertEqual([record["receipt"] for record in snapshot["filings"]], receipts)

    def test_restore_keeps_verified_dart_mirrors_when_a_later_kind_filing_is_unavailable(self):
        receipts = ["20260326000003", "20260326000004"]
        filings = [{"receipt": receipt, "issuer": "ckd", "subject": "ckd", "topic": "value_plan", "kind": {}}
                   for receipt in receipts]
        manifest = {"schemaVersion": 1, "checkedThrough": "2026-03-26", "filings": filings}
        unavailable = True

        def verify_kind(filing, cache, published, listing, refresh, restore, read_original, *, original_filing=None):
            receipt = filing["receipt"]
            read_original(receipt + "-pair.html", "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt, receipt)
            if unavailable and receipt == receipts[1]:
                raise CollectionError("official_source_unavailable")
            return filing

        with (TemporaryDirectory() as directory, patch("prepare_public_event_evidence.fetch", return_value=b"official mirror") as fetch,
              patch("prepare_public_event_evidence.kind_event_filing", side_effect=verify_kind),
              patch("prepare_public_event_evidence.sleep")):
            cache = Path(directory)
            with self.assertRaisesRegex(CollectionError,"official_source_unavailable"):
                build_snapshot(manifest,cache,restore=True)
            self.assertEqual((cache / f"{receipts[0]}-pair.html").read_bytes(),b"official mirror")
            self.assertFalse((cache / f"{receipts[1]}-pair.html").exists())
            unavailable = False
            fetch.reset_mock()
            snapshot = build_snapshot(manifest,cache,restore=True)
            self.assertEqual(snapshot["filings"],filings)
            self.assertEqual(fetch.call_count,1)
