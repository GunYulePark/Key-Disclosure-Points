import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from ai_analyzer import Deferred, ReviewError
from central_sync import SyncError
from chat_gemini import ChatGemini, SharedGemini


EVIDENCE = [
    {'id': 'treasury', 'kind': 'rule', 'title': '공시 규정', 'text': '보유 여부에 따라 첨부한다.'},
    {'id': 'ckd-fact', 'kind': 'fact', 'title': '종근당 제출 자료', 'text': '종근당 분기 접수 확인', 'company': '종근당'},
    {'id': 'hold-fact', 'kind': 'fact', 'title': '홀딩스 제출 자료', 'text': '홀딩스 분기 접수 확인', 'company': '종근당홀딩스'},
    {'id': 'private-db', 'kind': 'central', 'title': '비공개 DB', 'text': '사내 문서 표식'},
]
TEST_CREDENTIAL = 'fixture_key_for_unit_test_only'


def serialized_answer(ids, insufficient=False):
    return {'status': 'completed', 'steps': [{'type': 'model_output', 'content': [{
        'type': 'text', 'text': json.dumps({'ids': ids, 'insufficient': insufficient})}]}]}


class GeminiChatTests(unittest.TestCase):
    def test_only_company_public_evidence_and_known_intent_reach_model(self):
        requests = []

        def call(body):
            requests.append(body)
            return serialized_answer(['ckd-fact', 'treasury'])

        model = ChatGemini(EVIDENCE, 'fixture-model', transport=call)
        args = {'company': 'ckd', 'intent': 'requirements', 'ids': ['treasury', 'ckd-fact', 'hold-fact']}
        self.assertEqual(model.answer(args, TEST_CREDENTIAL)['ids'], ['ckd-fact', 'treasury'])
        self.assertFalse(requests[0]['store'])
        self.assertNotIn('tools', requests[0])
        transmitted = requests[0]['input'][0]['text']
        self.assertNotIn(TEST_CREDENTIAL, transmitted)
        self.assertNotIn('홀딩스 분기', transmitted)
        self.assertNotIn('사내 문서 표식', transmitted)
        with self.assertRaises(ValueError):
            model.answer({**args, 'question': '내부 사건'}, TEST_CREDENTIAL)
        with self.assertRaises(ValueError):
            model.answer({**args, 'ids': ['private-db']}, TEST_CREDENTIAL)
        self.assertEqual(len(requests), 1)

    def test_unknown_and_duplicate_model_evidence_are_rejected(self):
        args = {'company': 'all', 'intent': 'facts', 'ids': ['treasury']}
        for invalid in [['invented-source'], ['treasury', 'treasury']]:
            model = ChatGemini(EVIDENCE, 'fixture-model', transport=lambda _: serialized_answer(invalid))
            with self.assertRaises(ReviewError):
                model.answer(args, TEST_CREDENTIAL)
        missing = ChatGemini(EVIDENCE, 'fixture-model', transport=lambda _: self.fail('no credential'))
        with self.assertRaisesRegex(ReviewError, 'gemini_key_required'):
            missing.answer(args)

    def test_key_connection_checks_the_provider_with_existing_public_evidence(self):
        sent = []

        def call(body):
            sent.append(body)
            return serialized_answer(['treasury'])

        model = ChatGemini(EVIDENCE, 'fixture-model', transport=call)
        self.assertEqual(model.verify_key(TEST_CREDENTIAL)['ids'], ['treasury'])
        self.assertEqual(len(sent), 1)
        self.assertNotIn(TEST_CREDENTIAL, json.dumps(sent))

    def test_shared_adapter_passes_only_known_request_fields_on_existing_user_client(self):
        events = []

        class User:
            def json(self, path, **kwargs):
                events.append((path, kwargs))
                if kwargs['body'] == {'status': True}:
                    return {'ready': True}
                return {'ids': ['TREASURY_ATTACHMENT'], 'insufficient': False}

        adapter = SharedGemini()
        user = User()
        self.assertTrue(adapter.ready(user))
        question = {'company': 'ckd', 'intent': 'requirements', 'ids': ['TREASURY_ATTACHMENT']}
        self.assertEqual(adapter.answer(user, question)['ids'], ['TREASURY_ATTACHMENT'])
        self.assertEqual(events[1], (adapter.path, {'method': 'POST', 'body': question, 'timeout': 55}))
        with self.assertRaises(ValueError):
            adapter.answer(user, {**question, 'question': 'private'})
        self.assertEqual(len(events), 2)

        class Limited:
            def json(self, *_args, **_kwargs):
                raise SyncError('http_429')

        self.assertFalse(adapter.ready(Limited()))
        with self.assertRaises(Deferred):
            adapter.answer(Limited(), question)
