import json
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, quote, urlsplit
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from central_ingest import stable_id
from central_sync import BUCKET, SyncError, identity
from evidence_cloud import ViewerSessions
from evidence_locations import EXTRACTOR_VERSION, canonical_location
from evidence_view import evidence_view
from serve_evidence import app, build_indexes
from test_case_pack import fixture
from chat_gemini import ChatGemini
from test_chat_gemini import EVIDENCE, TEST_CREDENTIAL, serialized_answer

WORKSPACE = '11111111-1111-4111-8111-111111111111'


def cloud_fixture():
    pack, raw = fixture()
    source = pack['sources'][0]
    source['title'] = 'Example law original'
    item = identity(source, WORKSPACE)
    version = item['version_id']
    anchor = source['anchors'][0]
    rows = {
        'kdp_document_versions': [{'id': version, 'document_id': item['document_id'],
                                   'sha256': source['sha256'], 'byte_length': source['bytes'],
                                   'version_label': source['version_label'], 'processing_status': 'ready'}],
        'kdp_document_files': [{'document_version_id': version, 'bucket_id': BUCKET,
                                'object_path': item['object_path'], 'sha256': source['sha256'],
                                'byte_length': source['bytes'], 'mime_type': 'text/html',
                                'verification_status': 'verified'}],
        'kdp_sources': [{'id': stable_id('source', source['url']), 'source_url': source['url'],
                         'rights_status': 'permitted', 'transfer_approved': 'true'}],
        'kdp_evidence_spans': [{'document_version_id': version, 'legacy_evidence_id': anchor['id'],
                                'kind': 'text', 'exact_text': anchor['text'], 'normalized_text_start': anchor['start'],
                                'page_index': None, 'location_note': None, 'verification_status': 'text_verified'}],
        'kdp_evidence_locations': [{'document_version_id': version, 'legacy_evidence_id': anchor['id'],
                                    'extractor_version': EXTRACTOR_VERSION, 'sha256': source['sha256'],
                                    'byte_length': source['bytes'],
                                    'location': canonical_location(evidence_view(source, anchor, raw))}],
    }
    state = {'downloads': 0, 'login_attempts': 0, 'workspace_allowed': True}

    class Reader:
        key = 'fixture-publishable'
        workspace = WORKSPACE
        def __init__(self, config, env):
            assert 'SUPABASE_DEV_SECRET_KEY' not in env
            assert 'SUPABASE_DEV_ACCESS_TOKEN' not in env
            self.token = ''

        def sign_in_with_password(self, email, password):
            state['login_attempts'] += 1
            if email != 'reader@example.test' or password != 'fixture-password':
                raise SyncError('http_400')
            self.token = 'must-stay-server-side'
            return 90

        def check_workspace(self):
            if not state['workspace_allowed']:
                raise SyncError('approved_workspace_membership_required')
            assert self.token == 'must-stay-server-side'
            return {'member_role': state.get('member_role', 'viewer'),
                    'intake_company_id': state.get('intake_company_id')}

        def json(self, path):
            self.check_workspace()
            url = urlsplit(path)
            table = url.path.rsplit('/', 1)[-1]
            filters = parse_qs(url.query)
            assert filters.pop('workspace_id') == ['eq.' + WORKSPACE]
            fields = filters.pop('select')[0].split(',')
            return [{field: r[field] for field in fields} for r in rows[table]
                    if all(['eq.' + str(r[key])] == expression for key, expression in filters.items())]

        def download_original(self, source):
            self.check_workspace()
            state['downloads'] += 1
            return raw

    return pack, raw, rows, state, Reader


class CloudViewerTests(unittest.TestCase):
    def setUp(self):
        self.pack, self.raw, self.rows, self.state, reader = cloud_fixture()
        self.now = 100
        sessions = ViewerSessions({}, {'SUPABASE_DEV_SECRET_KEY': 'never-pass-this',
                                       'KDP_SIGNIN_CKD_EMAIL': 'reader@example.test',
                                       'KDP_SIGNIN_CKD_ID': 'customckd'},
                                  client_factory=reader, clock=lambda: self.now)
        self.sessions = sessions
        self.addCleanup((root := tempfile.TemporaryDirectory()).cleanup)
        self.root = Path(root.name)
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), app(0, self.root, self.root, self.pack, WORKSPACE))
        port = self.server.server_port
        gemini = ChatGemini(EVIDENCE, 'fixture-model', transport=lambda _: serialized_answer(['treasury']))
        self.server.RequestHandlerClass = app(port, self.root, self.root, self.pack, WORKSPACE, sessions, gemini)
        self.origin = f'http://127.0.0.1:{port}'
        self.worker = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.worker.start()
        self.addCleanup(self.close_server)
        _, _, documents = build_indexes(self.pack, WORKSPACE)
        self.version = documents[0]['version_id']
        self.anchor = '/api/evidence/' + self.version + '/' + quote(documents[0]['anchors'][0]['id'])
        self.raw_url = '/api/original/' + self.version

    def close_server(self):
        self.server.shutdown()
        self.worker.join()
        self.server.server_close()

    def request(self, path, *, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        try:
            response = urlopen(Request(self.origin + path, data=data, headers=headers or {}), timeout=4)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.headers, response.read()

    def form(self):
        _, _, state = self.request('/api/session')
        return {'Origin': self.origin, 'X-KDP-CSRF': json.loads(state)['csrf'],
                'Content-Type': 'application/json'}

    def login(self):
        code, headers, data = self.request('/api/session', headers=self.form(), body={
            'email': 'reader@example.test', 'password': 'fixture-password'})
        self.assertEqual(code, 200)
        self.assertTrue(json.loads(data)['signed_in'])
        cookie = headers['Set-Cookie']
        self.assertIn('HttpOnly', cookie)
        self.assertIn('SameSite=Strict', cookie)
        self.assertNotIn('must-stay-server-side', cookie)
        self.assertNotIn(b'must-stay-server-side', data)
        return {'Cookie': cookie.split(';')[0]}

    def test_chat_source_route_requires_same_origin_and_current_session(self):
        path = '/api/chat/sources'
        body = {'company': 'ckd', 'terms': ['자기주식']}
        self.assertEqual(self.request(path, body=body)[0], 403)
        self.assertEqual(self.request(path, body=body, headers=self.form())[0], 401)
        headers = {**self.form(), **self.login()}
        with patch('serve_evidence.find_chat_sources', return_value=[{'id': 'from-approved-workspace'}]) as lookup:
            status, response_headers, raw = self.request(path, body=body, headers=headers)
        self.assertEqual(status, 200)
        self.assertEqual(response_headers['Cache-Control'], 'no-store')
        self.assertEqual(json.loads(raw), {'sources': [{'id': 'from-approved-workspace'}]})
        self.assertEqual(lookup.call_args.args[1], body)
        self.assertEqual(self.request(path, headers=headers)[0], 404)

    def test_central_rag_requires_session_and_same_origin_and_keeps_credentials_server_side(self):
        path = '/api/rag/search'
        body = {'kind': 'filing', 'company': 'hold', 'as_of': '2026-12-16', 'receipt': '20261012000414'}
        pdf = '/api/rag/pdf/filing%3A20261012000414%3Atest?sha256=' + 'a' * 64
        self.assertEqual(self.request(path, body=body)[0], 403)
        self.assertEqual(self.request(path, body=body, headers=self.form())[0], 401)
        self.assertEqual(self.request(pdf)[0], 401)
        self.assertEqual(self.request('/api/rag/status')[0], 401)
        headers = {**self.form(), **self.login()}
        with patch('serve_evidence.central_rag_status', return_value={'state': 'ready', 'version_count': 237}) as inventory:
            status, _, raw = self.request('/api/rag/status', headers=headers)
            self.assertEqual((status, json.loads(raw)['version_count']), (200, 237))
            self.assertEqual(inventory.call_args.args[0].workspace, WORKSPACE)
        self.assertEqual(self.request(path, body={**body, 'workspace': 'other'}, headers=headers)[0], 400)
        self.assertEqual(self.request(path, body={**body, 'as_of': '2026-02-30'}, headers=headers)[0], 400)
        self.assertEqual(self.request(path, body=body, headers={**headers, 'X-KDP-CSRF': 'bad'})[0], 403)
        with patch('serve_evidence.search_central_rag', return_value={'state': 'no_evidence', 'rows': []}) as search:
            status, response_headers, raw = self.request(path, body=body, headers=headers)
            self.assertEqual(status, 200)
            self.assertEqual(response_headers['Cache-Control'], 'no-store')
            self.assertNotIn(b'must-stay-server-side', raw)
            self.assertEqual(search.call_args.args[1], body)
        with patch('serve_evidence.central_rag_pdf', return_value=b'%PDF-fixture') as original:
            status, response_headers, raw = self.request(pdf, headers=headers)
            self.assertEqual((status, response_headers['Content-Type'], raw), (200, 'application/pdf', b'%PDF-fixture'))
            self.assertEqual(original.call_args.args[1:], ('filing:20261012000414:test', 'a' * 64))
            self.assertEqual(self.request(pdf, headers={**headers, 'Sec-Fetch-Site': 'cross-site'})[0], 403)
        with patch('serve_evidence.search_central_rag', side_effect=SyncError('http_401')):
            self.assertEqual(self.request(path, body=body, headers=headers)[0], 401)
        self.assertEqual(self.request(pdf, headers=headers)[0], 401)

    def test_gemini_registration_is_session_local_and_uses_public_ids(self):
        setup = '/api/chat/gemini-key'
        query = '/api/chat/gemini'
        payload = {'company': 'ckd', 'intent': 'requirements', 'ids': ['treasury']}
        self.assertEqual(self.request(setup, body={'key': TEST_CREDENTIAL}, headers=self.form())[0], 401)
        browser = self.login()
        another = self.login()
        headers = {**self.form(), **browser}
        self.assertEqual(self.request(query, body=payload, headers=headers)[0], 422)
        status, _, body = self.request(setup, body={'key': TEST_CREDENTIAL}, headers=headers)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {'gemini_ready': True})
        self.assertNotIn(TEST_CREDENTIAL.encode(), body)
        self.assertTrue(json.loads(self.request('/api/session', headers=browser)[2])['gemini_ready'])
        self.assertFalse(json.loads(self.request('/api/session', headers=another)[2])['gemini_ready'])
        self.assertEqual(self.request(query, body=payload, headers=headers)[0], 200)
        self.assertEqual(self.request(query, body={**payload, 'question': '사내 사건'}, headers=headers)[0], 400)

    def test_shared_gemini_is_ready_from_login_and_never_accepts_a_user_key(self):
        class SharedFixture:
            def ready(self, user):
                return user.check_workspace()['member_role'] == 'viewer'

            def answer(self, user, payload):
                user.check_workspace()
                return {'ids': payload['ids'], 'insufficient': False}

        self.server.RequestHandlerClass = app(self.server.server_port, self.root, self.root, self.pack,
                                              WORKSPACE, self.sessions, shared_gemini=SharedFixture())
        setup = '/api/chat/gemini-key'
        query = '/api/chat/gemini'
        payload = {'company': 'ckd', 'intent': 'requirements', 'ids': ['TREASURY_ATTACHMENT']}
        self.assertEqual(self.request(query, body=payload, headers=self.form())[0], 401)
        headers = {**self.form(), **self.login()}
        status = json.loads(self.request('/api/session', headers=headers)[2])
        self.assertTrue(status['gemini_ready'])
        self.assertTrue(status['shared_gemini'])
        self.assertEqual(self.request(setup, body={'key': TEST_CREDENTIAL}, headers=headers)[0], 409)
        self.assertEqual(json.loads(self.request(query, body=payload, headers=headers)[2])['ids'], ['TREASURY_ATTACHMENT'])

    def test_member_opens_cloud_evidence_and_downloads_without_local_original(self):
        for path in ('/api/catalog', self.anchor, self.raw_url):
            self.assertEqual(self.request(path)[0], 401)
        self.assertEqual(self.state['downloads'], 0)
        creds = self.login()
        code, _, body = self.request('/api/catalog', headers=creds)
        self.assertEqual(code, 200)
        self.assertEqual([s['version_id'] for s in json.loads(body)['sources']], [self.version])
        code, _, body = self.request(self.anchor, headers=creds)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(body)['status'], 'text_verified')
        self.assertEqual(json.loads(body)['location_check'], 'db_matched')
        code, headers, data = self.request(self.raw_url, headers=creds)
        self.assertEqual((code, data), (200, self.raw))
        self.assertIn('attachment', headers['Content-Disposition'])
        self.assertEqual(self.state['downloads'], 2)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_stale_or_cross_origin_form_never_reaches_auth_and_logout_revokes_read(self):
        form = {'email': 'reader@example.test', 'password': 'fixture-password'}
        for changed in ({'Origin': 'http://untrusted.test'}, {'X-KDP-CSRF': 'bad'}):
            code, _, _ = self.request('/api/session', body=form, headers={**self.form(), **changed})
            self.assertEqual(code, 403)
        self.assertEqual(self.state['login_attempts'], 0)
        creds = self.login()
        self.assertEqual(self.request(self.raw_url, headers={**creds, 'Sec-Fetch-Site': 'same-site'})[0], 403)
        code, headers, _ = self.request('/api/session/logout', body={}, headers={**self.form(), **creds})
        self.assertEqual(code, 200)
        self.assertIn('Max-Age=0', headers['Set-Cookie'])
        self.assertEqual(self.request(self.raw_url, headers=creds)[0], 401)

    def test_expired_or_removed_membership_cannot_read(self):
        creds = self.login()
        self.now = 200
        self.assertEqual(self.request(self.raw_url, headers=creds)[0], 401)
        creds = self.login()
        self.state['workspace_allowed'] = False
        self.assertEqual(self.request(self.raw_url, headers=creds)[0], 403)
        self.assertEqual(self.state['downloads'], 0)

    def test_intake_requires_same_origin_valid_session_and_current_write_role(self):
        path = '/api/intake/text'
        self.assertEqual(self.request('/api/intake')[0], 401)
        self.assertEqual(self.request(path, body={}, headers=self.form())[0], 401)
        credentials = {**self.form(), **self.login()}
        with patch('serve_evidence.store_entry', return_value='fixture-id') as save:
            self.assertEqual(self.request(path, body={}, headers=credentials)[0], 403)
            self.state['member_role'] = 'editor'
            self.assertEqual(self.request(path, body={}, headers={**credentials, 'Origin': 'https://example.test'})[0], 403)
            save.assert_not_called()
            response = self.request(path, body={'text': 'fixture'}, headers=credentials)
            self.assertEqual((response[0], json.loads(response[2])), (200, {'id': 'fixture-id'}))
            self.assertEqual(save.call_args.args[1], {'text': 'fixture'})

    def test_alias_requires_matching_membership_and_scope_restricts_upload(self):
        sign_in = {'identifier': 'customckd', 'password': 'fixture-password'}
        self.assertEqual(self.request('/api/session', body=sign_in, headers=self.form())[0], 403)
        self.state.update(member_role='editor', intake_company_id='ckd')
        status, headers, _ = self.request('/api/session', body=sign_in, headers=self.form())
        self.assertEqual(status, 200)
        credentials = {**self.form(), 'Cookie': headers['Set-Cookie'].split(';')[0]}
        with patch('serve_evidence.store_entry', return_value='fixture-id') as save:
            result = self.request('/api/intake/link', body={'company_id': 'hold'}, headers=credentials)
            self.assertEqual((result[0], json.loads(result[2])), (403, {'error': 'intake_company_scope'}))
            self.assertEqual(self.request('/api/intake/sites', body={}, headers=credentials)[0], 403)
            save.assert_not_called()
            for company in ('ckd', 'all'):
                result = self.request('/api/intake/link', body={'company_id': company}, headers=credentials)
                self.assertEqual(result[0], 200)

    def test_saved_locator_must_match_original_and_missing_locator_keeps_verified_preview(self):
        creds = self.login()
        self.rows['kdp_evidence_locations'][0]['location']['normalized_end'] += 1
        code, _, body = self.request(self.anchor, headers=creds)
        self.assertEqual(code, 422)
        self.assertEqual(json.loads(body)['error'], 'original_or_anchor_verification_failed')
        self.rows['kdp_evidence_locations'].clear()
        code, _, body = self.request(self.anchor, headers=creds)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(body)['location_check'], 'source_verified')

    def test_removed_approval_and_different_remote_anchor_fail_closed(self):
        creds = self.login()
        self.rows['kdp_sources'][0]['transfer_approved'] = 'false'
        code, _, listing = self.request('/api/catalog', headers=creds)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(listing)['sources'], [])
        self.rows['kdp_sources'][0]['transfer_approved'] = 'true'
        self.rows['kdp_evidence_spans'][0]['normalized_text_start'] = 999
        code, _, listing = self.request('/api/catalog', headers=creds)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(listing)['sources'], [])
        self.assertEqual(self.request(self.anchor, headers=creds)[0], 422)
        self.assertEqual(self.state['downloads'], 0)
        self.rows['kdp_document_files'][0]['sha256'] = 'a' * 64
        self.assertEqual(self.request(self.raw_url, headers=creds)[0], 404)
        self.assertEqual(self.state['downloads'], 0)


if __name__ == '__main__':
    unittest.main()
