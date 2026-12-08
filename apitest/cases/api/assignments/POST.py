"""Replay S01–S05 on isolated MySQL and the real Go API."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import perf_counter
from datetime import datetime, timedelta, timezone
from urllib.request import urlopen
from uuid import uuid4

from assignment_comment_cases import verify_assignment_comments
from correction_regrade_cases import verify_correction_regrade
from math_grading_cases import verify_math_grading
from worklist_cases import verify_worklists


def run(api):
    teacher = api.login('teacher_a')
    student = api.login('student_a')
    other_teacher = api.login('teacher_b')
    other_student = api.login('student_b')
    assignments = '/api/assignments'
    payload = {
        'id': uuid4().hex,
        'title': '分配律 API 验收',
        'due_at': (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
        'questions': [
            {'prompt': '解方程 2(x+3)=10', 'rubric': '括号里每项都要乘以 2'},
            {'prompt': '化简 3(x+2)', 'rubric': '得到 3x+6'},
        ],
    }
    aid = payload['id']
    path = assignments + '/' + aid
    api.request('POST', assignments, payload, token=student, status=403)
    api.request('POST', assignments, {**payload, 'questions': []}, token=teacher, status=400)
    draft = api.request('POST', assignments, payload, token=teacher)['data']
    assert draft['id'] == aid and draft['published_at'] is None
    assert api.request('POST', assignments, payload, token=teacher)['data'] == draft
    api.request('POST', assignments, {**payload, 'title': '不可覆盖'}, token=teacher, status=409)
    api.request('GET', path, token=student, status=404)
    api.request('POST', path+'/publish', token=other_teacher, status=404)
    api.request('POST', path+'/publish', token=student, status=403)
    published = api.request('POST', path+'/publish', token=teacher)['data']
    assert published['published_at'] and api.request('GET', path, token=student)['data'] == published
    assert api.request('POST', path+'/publish', token=teacher)['data'] == published
    api.request('GET', path, token=other_student, status=404)
    api.request('GET', assignments+'?class_id=b', token=student, status=400)
    assert aid not in {x['id'] for x in api.request('GET', assignments, token=other_student)['data']}

    answers = {'answers': ['2x+3=10', '3x+6']}
    submits = path+'/submissions'
    api.request('POST', submits, answers, token=teacher, status=403)
    api.request('POST', submits, answers, token=other_student, status=404)
    api.request('POST', submits, {'answers': ['漏答']}, token=student, status=400)
    def replay(_):
        started = perf_counter()
        result = api.request('POST', submits, answers, token=student)['data']['id']
        return result, round((perf_counter()-started)*1000, 2)

    with ThreadPoolExecutor(max_workers=20) as pool:
        samples = list(pool.map(replay, range(20)))
    ids = [value for value, _ in samples]
    sid = ids[0]
    assert len(set(ids)) == 1
    sql_scope = f"assignment_id='{aid}'"
    assert api.sql(f'SELECT COUNT(*) FROM assignment_submissions WHERE {sql_scope};') == '1'
    api.request('POST', submits, {'answers': ['改写', '3x+6']}, token=student, status=409)
    assert api.request('GET', submits, token=teacher)['data'][0]['id'] == sid

    detail = '/api/submissions/'+sid
    clone_id = uuid4().hex
    clone_name = 'assignment_observer_'+clone_id[:8]
    api.sql(f"INSERT INTO users(id,username,password_hash,role,class_id,active,created_at) SELECT '{clone_id}','{clone_name}',password_hash,role,class_id,1,UTC_TIMESTAMP(6) FROM users WHERE username='student_a';")
    try:
        peer = api.request('POST','/api/auth/login',{'username':clone_name,'password':api.passwords['student_a']})['data']['access_token']
        api.request('GET', detail, token=peer, status=404)
        assert api.request('GET', submits, token=peer)['data'] == []
        api.sql(f"UPDATE assignments SET due_at=UTC_TIMESTAMP(6) WHERE id='{aid}';")
        api.request('POST', submits, answers, token=peer, status=409)
        assert api.request('POST', submits, answers, token=student)['data']['id'] == sid
    finally:
        api.sql(f"DELETE FROM users WHERE id='{clone_id}';")

    a_title = 'review-reference-'+aid[:8]+'.md'
    a_material = api.upload(a_title,'分配律：括号内每一项都要乘以括号外的因数。',teacher,'ref-'+aid)['data']
    assert api.wait_task(a_material['task_id'],teacher)['status'] == 'succeeded'
    chunk = api.sql(f"SELECT id FROM knowledge_chunks WHERE material_id='{a_material['material_id']}' LIMIT 1;")
    assert len(chunk) == 36
    b_material = api.upload('other-review-'+aid[:8]+'.md','B班专用讲义：不得绑定到A班。',other_teacher,'other-ref-'+aid)['data']
    assert api.wait_task(b_material['task_id'],other_teacher)['status'] == 'succeeded'
    other_chunk = api.sql(f"SELECT id FROM knowledge_chunks WHERE material_id='{b_material['material_id']}' LIMIT 1;")
    assert len(other_chunk) == 36
    marks = {'marks': [
        {'score': 50, 'comment': '请再检查括号内第二项。', 'needs_correction': True, 'reason': '去括号漏乘', 'chunk_id': chunk},
        {'score': 100, 'comment': '答案正确。'},
    ]}
    review = detail+'/review'
    api.request('GET', detail, token=other_student, status=404)
    api.request('POST', review, marks, token=student, status=403)
    api.request('POST', review, marks, token=other_teacher, status=404)
    api.request('POST', review, {'marks': [{'comment': '缺分数'}, marks['marks'][1]]}, token=teacher, status=400)
    api.request('POST', review, {'marks': [marks['marks'][0], {**marks['marks'][1], 'chunk_id': other_chunk}]}, token=teacher, status=404)
    assert api.sql(f"SELECT COUNT(*) FROM assignment_feedback WHERE submission_id='{sid}';") == '0'
    api.sql('RENAME TABLE audit_events TO audit_events_assignment_backup;')
    try:
        api.request('POST', review, marks, token=teacher, status=503)
        assert api.sql(f"SELECT COUNT(*) FROM assignment_feedback WHERE submission_id='{sid}';") == '0'
        assert api.sql(f"SELECT reviewed_at IS NULL FROM assignment_submissions WHERE id='{sid}';") == '1'
    finally:
        api.sql('RENAME TABLE audit_events_assignment_backup TO audit_events;')
    api.request('POST', review, marks, token=teacher)
    api.request('POST', review, marks, token=teacher)
    assert api.sql(f"SELECT COUNT(*) FROM assignment_feedback WHERE submission_id='{sid}';") == '2'

    mistakes = '/api/mistakes'
    assert api.request('GET', mistakes+'?assignment_id='+aid, token=other_student)['data']['items'] == []
    api.request('GET', mistakes, token=teacher, status=403)
    api.request('GET', mistakes+'?status=invalid', token=student, status=400)
    filters = '?assignment_id='+aid
    book = api.request('GET', mistakes+filters+'&status=pending', token=student)['data']
    assert book['pending'] >= 1 and len(book['items']) == 1
    entry = book['items'][0]
    assert (entry['answer'],entry['reason'],entry['chunk_id']) == (answers['answers'][0],'去括号漏乘',chunk)
    assert api.request('GET','/api/retrieval/chunks/'+entry['chunk_id'],token=student)['data']['material_title'] == a_title

    question = detail+'/questions/1'
    hint_evidence = verify_hint(api, teacher, student, other_student, question, chunk, payload)
    api.request('POST', question+'/confirm', token=teacher, status=409)
    api.request('POST', question+'/confirm', token=student, status=403)
    correction = {'answer':'2x+6=10。'}
    api.request('POST', question+'/correction', correction, token=other_student, status=404)
    api.request('POST', question+'/correction', correction, token=student)
    api.request('POST', question+'/correction', correction, token=student)
    api.request('POST', question+'/correction', {'answer':'覆盖订正'}, token=student, status=409)
    assert len(api.request('GET', mistakes+filters+'&status=submitted', token=student)['data']['items']) == 1

    reason = '继续把等式化简，写出 x 的值。'
    returned = {'round':1,'reason':reason}
    archive_count = f"SELECT COUNT(*) FROM assignment_correction_returns WHERE submission_id='{sid}';"
    api.request('POST', question+'/return', returned, token=student, status=403)
    api.request('POST', question+'/return', returned, token=other_teacher, status=404)
    api.request('POST', question+'/return', {**returned,'reason':' '}, token=teacher, status=400)
    api.sql('RENAME TABLE audit_events TO audit_events_return_backup;')
    try:
        api.request('POST', question+'/return', returned, token=teacher, status=503)
        assert api.sql(archive_count) == '0'
        assert api.sql(f"SELECT correction FROM assignment_feedback WHERE submission_id='{sid}' AND question_number=1;") == correction['answer']
    finally:
        api.sql('RENAME TABLE audit_events_return_backup TO audit_events;')

    api.request('POST', question+'/return', returned, token=teacher)
    api.request('POST', question+'/return', returned, token=teacher)
    api.request('POST', question+'/return', {**returned,'reason':'覆盖已存意见'}, token=teacher, status=409)
    assert api.sql(archive_count) == '1'
    api.request('POST', question+'/confirm', {'round':1}, token=teacher, status=409)
    api.request('POST', question+'/correction', correction, token=student, status=409)
    book = api.request('GET', mistakes+filters+'&status=returned', token=student)['data']
    assert len(book['items']) == 1 and book['pending'] >= 1
    assert book['items'][0]['round'] == 2 and book['items'][0]['correction'] == ''
    history = book['items'][0]['history']
    assert len(history) == 1 and (history[0]['round'],history[0]['answer'],history[0]['reason']) == (1,correction['answer'],reason)
    before_hint = fixture_metrics()['chatCalls']
    api.request('POST', question+'/hint', token=student)
    observed = fixture_metrics()
    sent = json.loads(observed['lastChat']['messages'][1]['content'])
    assert observed['chatCalls'] == before_hint+1 and sent['answer'] == correction['answer'] and sent['reason'] == reason

    second = {'round':2,'answer':'2x+6=10，所以 x=2。'}
    api.request('POST', question+'/correction', second, token=student)
    api.request('POST', question+'/confirm', {'round':2}, token=other_teacher, status=404)
    api.request('POST', question+'/confirm', {'round':1}, token=teacher, status=409)
    api.request('POST', question+'/confirm', {'round':2}, token=teacher)
    api.request('POST', question+'/confirm', {'round':2}, token=teacher)
    api.request('POST', question+'/return', {'round':2,'reason':'确认后退回'}, token=teacher, status=409)
    rows = api.request('GET', mistakes+filters+'&status=confirmed', token=student)['data']['items']
    assert len(rows) == 1 and rows[0]['correction'] == second['answer'] and rows[0]['answer'] == answers['answers'][0]
    assert rows[0]['history'] == history
    verify_correction_race(api, teacher, student, payload)
    assert api.request('GET', mistakes+filters+'&reason=unmatched', token=student)['data']['items'] == []
    final_calls = fixture_metrics()['chatCalls']
    api.request('POST', question+'/hint', token=student, status=409)
    assert fixture_metrics()['chatCalls'] == final_calls
    reviewed = api.request('GET', detail, token=student)['data']
    assert reviewed['feedback'][0]['score'] == 50 and reviewed['feedback'][0]['confirmed_at']
    assert reviewed['answers'] == answers['answers']

    output = Path(os.environ.get('APITEST_REPORT_DIR', Path(__file__).resolve().parents[4]/'reports/api'))
    output.mkdir(parents=True, exist_ok=True)
    times = sorted(elapsed for _,elapsed in samples)
    evidence = {'status': 'passed', 'workers': 20, 'requests': 20, 'distinct_submission_ids': 1,
                'submission_rows': 1, 'p95_ms': times[18], 'samples_ms': times,
                'review_rolled_back_when_audit_unavailable': True, 'same_class_peer_denied': True,
                'cross_class_denied': True, 'distinct_mistakes_after_retry': 1, 'hint': hint_evidence,
                'correction_rework': {'history_rows': 1,'confirmed_round': 2,'return_audit_rollback': True,'concurrent_return_confirm_one_winner': True}}
    evidence['math_grading'] = verify_math_grading(api, teacher, student, other_student)
    evidence['assignment_comments'] = verify_assignment_comments(api, teacher, student, other_teacher, fixture_metrics)
    evidence['worklists'] = verify_worklists(api, teacher, student, other_teacher, other_student)
    evidence['correction_regrade'] = verify_correction_regrade(api, teacher, student, other_student)
    (output/'assignment-evidence.json').write_text(json.dumps(evidence,indent=2)+'\n')

def fixture_metrics():
    fixture = os.environ.get('FIXTURE_URL', 'http://127.0.0.1:3012')
    with urlopen(fixture+'/metrics', timeout=5) as response:
        return json.load(response)


def verify_hint(api, teacher, student, other_student, question, chunk, original):
    path = question+'/hint'
    before = fixture_metrics()
    api.request('POST', path, status=401)
    api.request('POST', path, token=teacher, status=403)
    api.request('POST', path, token=other_student, status=404)
    api.request('POST', path, {'class_id': 'b'}, token=student, status=400)
    assert fixture_metrics()['chatCalls'] == before['chatCalls']

    result = api.request('POST', path, token=student)['data']
    assert result['status'] == 'ready' and result['fixture'] and result['source']['chunk_id'] == chunk
    assert '检查括号里的每一项' in result['hint']
    observed = fixture_metrics()
    assert observed['chatCalls']-before['chatCalls'] == 1 and observed['calls'] == before['calls']
    sent = observed['lastChat']
    assert sent['max_tokens'] == 200 and sent['temperature'] == 0
    assert set(sent) == {'model', 'messages', 'stream', 'temperature', 'max_tokens'}
    assert [m['role'] for m in sent['messages']] == ['system','user']
    fields = json.loads(sent['messages'][1]['content'])
    assert set(fields) == {'question','answer','reason','evidence'}
    assert fields['question'] == original['questions'][0]['prompt'] and fields['answer'] == '2x+3=10'
    assert fields['reason'] == '去括号漏乘' and fields['evidence'] == result['source']['excerpt']

    no_source = {**original, 'id': uuid4().hex,
                 'questions':[{'prompt':'vjkqynwptkqm','rubric':'独立无资料样本'}]}
    empty = '/api/assignments/'+no_source['id']
    api.request('POST','/api/assignments',no_source,token=teacher)
    api.request('POST',empty+'/publish',token=teacher)
    submitted = api.request('POST',empty+'/submissions',{'answers':['没有关联材料']},token=student)['data']['id']
    details = '/api/submissions/'+submitted
    api.request('POST',details+'/review',{'marks':[{'score':20,'comment':'回看题目','needs_correction':True,'reason':'需要订正'}]},token=teacher)
    assert api.request('POST',details+'/questions/1/hint',token=student)['data']['status'] == 'no_evidence'
    assert fixture_metrics()['chatCalls'] == observed['chatCalls']

    try:
        for i,mode in enumerate(['hint-fail','hint-malformed'],1):
            api.fixture(mode)
            api.request('POST',path,token=student,status=503)
            assert fixture_metrics()['chatCalls'] == observed['chatCalls']+i
    finally:
        api.fixture()
    assert fixture_metrics()['calls'] == before['calls']
    return {'normal_model_calls':1,'embedding_calls':0,'max_tokens':200,
            'denied_model_calls':0,'no_evidence_model_calls':0,
            'upstream_rate_limit':'503, no retry','malformed_stream':'503, no retry'}

def verify_correction_race(api, teacher, student, draft):
    fresh = {**draft,'id': uuid4().hex,'title':'退回与确认竞态验收','questions':draft['questions'][:1]}
    path = '/api/assignments/'+fresh['id']
    api.request('POST','/api/assignments',fresh,token=teacher)
    api.request('POST',path+'/publish',token=teacher)
    sid = api.request('POST',path+'/submissions',{'answers':['初次答案']},token=student)['data']['id']
    detail = '/api/submissions/'+sid
    api.request('POST',detail+'/review',{'marks':[{'score':30,'comment':'继续订正','needs_correction':True,'reason':'遗漏条件'}]},token=teacher)
    question = detail+'/questions/1'
    api.request('POST',question+'/correction',{'answer':'首轮订正'},token=student)
    with ThreadPoolExecutor(max_workers=2) as pool:
        confirmed = pool.submit(api.request,'POST',question+'/confirm',{'round':1},token=teacher,status=(200,409))
        returned = pool.submit(api.request,'POST',question+'/return',{'round':1,'reason':'补全过程'},token=teacher,status=(200,409))
        assert {confirmed.result()['code'],returned.result()['code']} == {'OK','CONFLICT'}
    state = api.request('GET',detail,token=student)['data']['feedback'][0]
    assert bool(state['confirmed_at']) != bool(state['history'])
