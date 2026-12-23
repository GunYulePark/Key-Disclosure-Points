"""Serve the private development evidence preview on this computer only."""
from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import secrets
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from agm_application_review import review as review_agm_application
from agm_rag_trace import trace as trace_agm_rag
from case_pack import validate_pack
from central_ingest import read_json
from central_intake import PDF_LIMIT, add_site, entry, file_for, intake_list, notes_for, store_entry
from central_rag import original_filing as central_rag_filing, original_pdf as central_rag_pdf, search as search_central_rag
from central_rag import status as central_rag_status
from central_sync import SyncError, identity, safe_target
from ai_analyzer import Deferred, ReviewError
from chat_gemini import ChatGemini, SharedGemini, clean_key
from chat_sources import find_chat_sources
from evidence_cloud import ViewerSessions, catalog_for, check_saved_location, load_original
from evidence_view import evidence_view
from filing_review import review as review_central_filing
from official_rule_review import review_rule
from ownership_citations import ownership_citations


def build_indexes(pack, workspace):
    validate_pack(pack)
    sources, anchors, catalog = {}, {}, []
    for source in pack['sources']:
        version = identity(source, workspace)['version_id']
        sources[version] = source
        entries = []
        for anchor in source['anchors']:
            anchors[(version, anchor['id'])] = anchor
            entries.append({'id': anchor['id'], 'label': anchor.get('text', anchor.get('location')),
                            'page': anchor.get('pdf_page'), 'kind': anchor['kind']})
        catalog.append({'id': source['id'], 'version_id': version, 'title': source['title'],
                        'version_label': source['version_label'], 'format': source['format'],
                        'anchors': entries})
    return sources, anchors, catalog


def verified_bytes(cache, source):
    path = safe_target(cache, source['cache_key'])
    if path.stat().st_size != source['bytes']:
        raise ValueError('original_hash_or_size_mismatch')
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != source['sha256']:
        raise ValueError('original_hash_or_size_mismatch')
    return data


def app(port, site, cache, pack, workspace, sessions=None, gemini=None, shared_gemini=None):
    sources, anchors, catalog = build_indexes(pack, workspace)
    host = f'127.0.0.1:{port}'
    origin = 'http://' + host
    cookie_name = f'kdp_viewer_{port}'

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def read_post(self, size):
            self.post_received = True
            return self.rfile.read(size)

        def discard_small_post(self):
            if self.command != 'POST' or getattr(self, 'post_received', False) or 'Transfer-Encoding' in self.headers:
                return
            lengths = self.headers.get_all('Content-Length') or []
            if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal() or len(lengths[0]) > 4:
                return
            size = int(lengths[0])
            if not 0 < size < 8192:
                return
            # A short JSON body may still be in transit when a guard or logout returns.
            # Discard it before the HTTP/1.0 close so Windows can deliver the response.
            timeout = self.connection.gettimeout()
            try:
                self.connection.settimeout(.25)
                self.read_post(size)
            except OSError:
                pass
            finally:
                self.connection.settimeout(timeout)

        def send(self, raw, mime, status=200, *, filename=None, cookie=None):
            self.discard_small_post()
            self.send_response(status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Referrer-Policy', 'same-origin')
            self.send_header('Content-Security-Policy',
                             "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
                             "worker-src 'self' blob:; connect-src 'self'; img-src 'self' blob: data:; "
                             "style-src 'self' 'unsafe-inline'; font-src 'self' blob:; frame-ancestors 'none'; "
                             "form-action 'none'; base-uri 'none'")
            if filename:
                self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
            if cookie is not None:
                identifier, ttl = cookie
                self.send_header('Set-Cookie',
                                 f'{cookie_name}={identifier}; Max-Age={ttl}; Path=/api; HttpOnly; SameSite=Strict')
            self.end_headers()
            self.wfile.write(raw)

        def json(self, payload, status=200, *, cookie=None):
            self.send(json.dumps(payload, ensure_ascii=False).encode(), 'application/json; charset=utf-8',
                      status, cookie=cookie)

        def local_request(self):
            return (self.headers.get('Host') == host
                    and self.headers.get('Sec-Fetch-Site') in (None, 'none', 'same-origin'))

        def session_id(self):
            try:
                cookie = SimpleCookie(self.headers.get('Cookie', '')).get(cookie_name)
                return cookie.value if cookie else ''
            except CookieError:
                return ''

        def session_state(self, user=None):
            if sessions is None:
                return {'mode': 'cache', 'signed_in': True}
            if shared_gemini:
                ready = user is not None and shared_gemini.ready(user)
            else:
                ready = user is not None and gemini is not None and bool(gemini.key or sessions.chat_key(self.session_id()))
            return {'mode': 'supabase', 'signed_in': user is not None, 'csrf': sessions.csrf,
                    'gemini_ready': ready, 'shared_gemini': shared_gemini is not None}

        def intake_error(self, error):
            code = str(error)
            if code == 'http_401':
                sessions.remove(self.session_id())
                self.json({'error': 'auth_required'}, 401, cookie=('', 0))
            elif isinstance(error, FileNotFoundError):
                self.json({'error': 'intake_missing'}, 404)
            elif code == 'intake_company_scope':
                self.json({'error': code}, 403)
            elif code in ('http_403', 'approved_workspace_membership_required', 'approved_workspace_not_visible'):
                self.json({'error': 'intake_editor_required'}, 403)
            elif code == 'intake_pending_other_editor':
                self.json({'error': code}, 409)
            elif isinstance(error, (ValueError, TypeError)):
                self.json({'error': code if code in ('invalid_intake_pdf', 'invalid_intake_url', 'intake_integrity_failed')
                           else 'invalid_intake'}, 422)
            else:
                self.json({'error': 'intake_request_failed'}, 502)

        def intake_post(self, action):
            user = sessions.get(self.session_id())
            if user is None:
                self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                return
            try:
                membership = user.check_workspace()
                if membership['member_role'] not in ('owner', 'editor'):
                    self.json({'error': 'intake_editor_required'}, 403)
                    return
                size = int(self.headers.get('Content-Length', '0'))
                self.connection.settimeout(60)
                mime = self.headers.get_content_type()
                if action == 'pdf':
                    metadata = self.headers.get('X-KDP-Intake', '')
                    if mime != 'application/pdf' or not 0 < size <= PDF_LIMIT or not 0 < len(metadata) <= 40000:
                        raise ValueError('invalid_intake_pdf')
                    payload = json.loads(unquote(metadata))
                    if not isinstance(payload, dict):
                        raise ValueError()
                    raw = self.read_post(size)
                    if len(raw) != size:
                        raise ValueError('invalid_intake_pdf')
                else:
                    if mime != 'application/json' or not 0 < size <= 1600000:
                        raise ValueError()
                    payload = json.loads(self.read_post(size))
                    if not isinstance(payload, dict):
                        raise ValueError()
                    raw = None
                company = membership.get('intake_company_id')
                if company and (action == 'site' or payload.get('company_id') not in ('all', company)):
                    raise SyncError('intake_company_scope')
                if action == 'site':
                    result = add_site(user, payload)
                else:
                    result = {'id': store_entry(user, payload, pdf=raw, link_only=action == 'link')}
                self.json(result)
            except (KeyError, TypeError, ValueError, SyncError, TimeoutError) as error:
                self.intake_error(error)

        def rag_post(self, handler):
            user = sessions.get(self.session_id())
            if user is None:
                self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                return
            try:
                lengths = self.headers.get_all('Content-Length') or []
                if (len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal()
                        or len(lengths[0]) > 4 or not 0 < int(lengths[0]) < 8192
                        or 'Transfer-Encoding' in self.headers or self.headers.get_content_type() != 'application/json'):
                    raise ValueError('invalid_rag_query')
                self.connection.settimeout(10)
                task = json.loads(self.read_post(int(lengths[0])))
            except (ValueError, TimeoutError):
                self.json({'error': 'invalid_rag_query'}, 400)
                return
            try:
                self.json(handler(user, task))
            except (ValueError, TypeError, KeyError, SyncError) as error:
                code = str(error)
                if code in ('http_401', 'http_403', 'approved_workspace_membership_required',
                            'approved_workspace_not_visible', 'permanent_auth_user_required'):
                    sessions.remove(self.session_id())
                    self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                elif code == 'invalid_rag_query':
                    self.json({'error': code}, 400)
                else:
                    self.json({'error': 'central_rag_unavailable'}, 502)

        def do_POST(self):
            self.post_received = False
            if (not self.local_request() or self.headers.get('Origin') != origin
                    or sessions is None or not secrets.compare_digest(
                        self.headers.get('X-KDP-CSRF', '').encode('utf8'), sessions.csrf.encode('ascii'))):
                self.json({'error': 'local_origin_required'}, 403)
                return
            if self.path == '/api/session/logout':
                sessions.remove(self.session_id())
                self.json(self.session_state(), cookie=('', 0))
                return
            rag_routes = {'/api/rag/search': search_central_rag, '/api/rag/filing-review': review_central_filing,
                          '/api/rag/rule-review': review_rule, '/api/rag/ownership-citations': ownership_citations,
                          '/api/rag/agm-trace': trace_agm_rag, '/api/rag/agm-application': review_agm_application}
            if self.path in rag_routes:
                self.rag_post(rag_routes[self.path])
                return
            intake_routes = {'/api/intake/pdf': 'pdf', '/api/intake/text': 'text',
                             '/api/intake/link': 'link', '/api/intake/sites': 'site'}
            if self.path in intake_routes:
                self.intake_post(intake_routes[self.path])
                return
            if self.path in ('/api/chat/sources', '/api/chat/gemini-key', '/api/chat/gemini'):
                self.chat_post()
                return
            if self.path != '/api/session':
                self.json({'error': 'unknown_action'}, 404)
                return
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size < 8192 or self.headers.get_content_type() != 'application/json':
                    raise ValueError()
                payload = json.loads(self.read_post(size))
                identifier = payload.get('identifier', payload.get('email'))
                password = payload['password']
                if not isinstance(identifier, str) or not isinstance(password, str) or not identifier.strip() or not password:
                    raise ValueError()
            except (KeyError, TypeError, ValueError):
                self.json({'error': 'invalid_login_form'}, 400)
                return
            try:
                cookie = sessions.login(identifier.strip(), password)
            except SyncError as error:
                code = str(error)
                if code in {'http_400', 'http_401', 'http_403', 'auth_session_not_available', 'auth_signin_failed'}:
                    self.json({'error': 'auth_signin_failed'}, 401)
                elif code in {'approved_workspace_membership_required', 'approved_workspace_not_visible',
                              'permanent_auth_user_required'}:
                    self.json({'error': 'workspace_access_denied'}, 403)
                else:
                    self.json({'error': 'cloud_request_failed'}, 502)
                return
            except (KeyError, TypeError, ValueError):
                self.json({'error': 'cloud_request_failed'}, 502)
                return
            sessions.remove(self.session_id())
            self.json(self.session_state(sessions.get(cookie[0])), cookie=cookie)

        def chat_post(self):
            identifier = self.session_id()
            user = sessions.get(identifier)
            if user is None:
                self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                return
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= 4096 or self.headers.get_content_type() != 'application/json':
                    raise ValueError('invalid_chat_query')
                self.connection.settimeout(10)
                payload = json.loads(self.read_post(size))
                if self.path == '/api/chat/sources':
                    self.json({'sources': find_chat_sources(user, payload)})
                    return
                if shared_gemini:
                    if self.path == '/api/chat/gemini-key':
                        self.json({'error': 'shared_gemini_managed'}, 409)
                    else:
                        self.json(shared_gemini.answer(user, payload))
                    return
                user.check_workspace()
                if gemini is None:
                    raise ReviewError('gemini_unavailable')
                if self.path == '/api/chat/gemini-key':
                    key = clean_key(payload.get('key') if isinstance(payload, dict) and set(payload) == {'key'} else None)
                    gemini.verify_key(key)
                    if sessions.chat_key(identifier, key) is None:
                        self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                        return
                    self.json({'gemini_ready': True})
                else:
                    self.json(gemini.answer(payload, sessions.chat_key(identifier) or ''))
            except (ValueError, TypeError, TimeoutError):
                self.json({'error': 'invalid_chat_query'}, 400)
            except SyncError as error:
                if str(error) in ('http_401', 'http_403', 'approved_workspace_membership_required',
                                  'approved_workspace_not_visible', 'permanent_auth_user_required'):
                    sessions.remove(self.session_id())
                    self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                else:
                    self.json({'error': 'chat_sources_unavailable'}, 502)
            except Deferred:
                self.json({'error': 'gemini_busy_or_limited'}, 429)
            except ReviewError as error:
                code = str(error)
                if code in ('gemini_http_400', 'gemini_http_401', 'gemini_http_403'):
                    self.json({'error': 'gemini_key_rejected'}, 422)
                elif code == 'gemini_key_required':
                    self.json({'error': code}, 422)
                else:
                    self.json({'error': 'gemini_unavailable'}, 502)

        def do_GET(self):
            path = urlsplit(self.path).path
            # A click from the chat may navigate cross-site to the static entry.
            # The entry contains no data; its subsequent API calls stay same-origin.
            public_entry = path == '/' and self.headers.get('Host') == host
            if not public_entry and not self.local_request():
                self.json({'error': 'local_origin_required'}, 403)
                return
            parts = [unquote(part) for part in path.split('/')[1:]]
            user = sessions.get(self.session_id()) if sessions and path.startswith('/api/') else None
            if path == '/api/session':
                self.json(self.session_state(user))
                return
            if sessions and path.startswith('/api/') and user is None:
                self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                return
            try:
                if sessions and parts[:2] == ['api', 'intake']:
                    try:
                        if path == '/api/intake':
                            page = int(parse_qs(urlsplit(self.path).query).get('page', ['1'])[0])
                            if not 1 <= page <= 100000:
                                raise ValueError()
                            self.json(intake_list(user, page))
                        elif len(parts) == 3:
                            item = entry(user, parts[2], detail=True)
                            item.pop('object_path')
                            item['notes'] = notes_for(user, item['id'])
                            self.json(item)
                        elif len(parts) == 4 and parts[3] == 'pdf':
                            self.send(file_for(user, parts[2]), 'application/pdf', filename='original.pdf')
                        else:
                            raise FileNotFoundError()
                    except (SyncError, ValueError, TypeError, KeyError, FileNotFoundError) as error:
                        self.intake_error(error)
                elif sessions and path == '/api/rag/status':
                    self.json(central_rag_status(user))
                elif sessions and len(parts) == 4 and parts[:2] == ['api', 'rag'] and parts[2] in ('pdf', 'dart', 'kind'):
                    params = parse_qs(urlsplit(self.path).query, max_num_fields=2)
                    sha = params.get('sha256', [])
                    if len(sha) != 1:
                        raise FileNotFoundError()
                    if parts[2] == 'pdf':
                        self.send(central_rag_pdf(user, parts[3], sha[0]), 'application/pdf')
                    else:
                        selected = params.get('row', [])
                        if selected and (len(selected) != 1 or selected[0] not in ('0', '1', '2', '3', '4', '5')):
                            raise FileNotFoundError()
                        self.json(central_rag_filing(user, parts[3], sha[0], parts[2], int(selected[0]) if selected else None))
                elif path == '/api/catalog':
                    visible = catalog_for(user, sources, anchors, catalog) if sessions else catalog
                    self.json({'sources': visible})
                elif len(parts) == 4 and parts[:2] == ['api', 'evidence']:
                    version, anchor_id = parts[2:]
                    source = sources[version]
                    anchor = anchors[(version, anchor_id)]
                    data = load_original(user, source, version, anchor) if sessions else verified_bytes(cache, source)
                    view = evidence_view(source, anchor, data)
                    location_check = (check_saved_location(user, source, version, anchor, view)
                                      if sessions else 'source_verified')
                    self.json({'source_id': source['id'], 'version_id': version, 'anchor_id': anchor_id,
                               'title': source['title'], 'format': source['format'],
                               'source_url': source['url'], 'version_label': source['version_label'],
                               'sha256': source['sha256'], 'bytes': source['bytes'],
                               'raw_url': '/api/original/' + version, 'location_check': location_check, **view})
                elif len(parts) == 3 and parts[:2] == ['api', 'original']:
                    version = parts[2]
                    source = sources[version]
                    data = load_original(user, source, version) if sessions else verified_bytes(cache, source)
                    mime = 'image/jpeg' if source['format'] == 'jpg' else 'application/octet-stream'
                    self.send(data, mime, filename=source['cache_key'])
                elif path == '/' or parts[0] in ('assets', 'vendor'):
                    file = (site / ('index.html' if path == '/' else '/'.join(parts))).resolve()
                    if not file.is_relative_to(site) or not file.is_file():
                        raise KeyError()
                    mime = {'.mjs': 'application/javascript', '.js': 'application/javascript',
                            '.wasm': 'application/wasm'}.get(file.suffix, mimetypes.guess_type(file.name)[0])
                    self.send(file.read_bytes(), mime or 'application/octet-stream')
                else:
                    raise KeyError()
            except KeyError:
                self.json({'error': 'version_or_anchor_not_found'}, 404)
            except FileNotFoundError:
                self.json({'error': 'original_unavailable'}, 404)
            except SyncError as error:
                code = str(error)
                if sessions and code == 'http_401':
                    sessions.remove(self.session_id())
                    self.json({'error': 'auth_required'}, 401, cookie=('', 0))
                elif sessions and code in {'approved_workspace_membership_required',
                                           'approved_workspace_not_visible', 'permanent_auth_user_required',
                                           'http_403'}:
                    sessions.remove(self.session_id())
                    self.json({'error': 'workspace_access_denied'}, 403, cookie=('', 0))
                elif sessions and code in {'http_400', 'http_404'}:
                    self.json({'error': 'original_unavailable'}, 404)
                elif sessions:
                    self.json({'error': 'cloud_request_failed'}, 502)
                else:
                    self.json({'error': 'original_or_anchor_verification_failed'}, 422)
            except (ValueError, RuntimeError, RecursionError):
                self.json({'error': 'original_or_anchor_verification_failed'}, 422)

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--target', type=Path, required=True)
    parser.add_argument('--site', type=Path, default=Path('.local/task02/site'))
    parser.add_argument('--cache', type=Path, default=Path('.local/case-research/originals'))
    parser.add_argument('--pack', type=Path, default=Path('research/priority-case-pack-v2.json'))
    parser.add_argument('--port', type=int, default=8766)
    parser.add_argument('--cloud', action='store_true', help='Require Supabase Auth and read from private Storage')
    args = parser.parse_args()
    site = args.site.resolve()
    if not (site / 'index.html').is_file():
        parser.error('build the preview first: node scripts/build-evidence.mjs')
    target = read_json(args.target)
    if target.get('purpose') != 'kdp-development' or target.get('approved') is not True:
        parser.error('approved development target required')
    try:
        sessions = ViewerSessions(target, os.environ) if args.cloud else None
        local_key = os.environ.get('KDP_CHAT_GEMINI_KEY', '')
        provider = os.environ.get('KDP_CHAT_PROVIDER') or ('local' if local_key else 'supabase')
        if provider not in ('local', 'supabase'):
            raise ValueError('invalid_chat_provider')
        corpus = site / 'chat-public-evidence.json'
        model_config = Path(__file__).resolve().parents[1] / 'monitoring/ai-config.json'
        gemini = (ChatGemini(read_json(corpus), read_json(model_config)['model'], local_key)
                  if sessions and provider == 'local' and corpus.is_file() else None)
        shared_gemini = SharedGemini() if sessions and provider == 'supabase' else None
    except (SyncError, ValueError) as error:
        parser.error(str(error))
    with ThreadingHTTPServer(('127.0.0.1', args.port),
                             app(args.port, site, args.cache.resolve(), read_json(args.pack),
                                 target['workspace_id'], sessions, gemini, shared_gemini)) as server:
        print(f'http://127.0.0.1:{args.port}/', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
