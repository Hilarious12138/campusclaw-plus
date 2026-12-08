"""Verify whole-paper draft and teacher release on isolated MySQL and a model fixture."""

import json
from uuid import uuid4

from math_grading_cases import draft, math_question, publish


def create_submission(api, teacher, student, title, questions, answers):
    payload = draft(title, questions)
    assignment = publish(api, teacher, payload)
    submission = api.request(
        "POST", assignment + "/submissions", {"answers": answers}, token=student,
    )["data"]
    path = "/api/submissions/" + submission["id"]
    return path, submission


def published_row(api, submission_id):
    reply = api.sql(
        "SELECT JSON_OBJECT('revision', revision, 'comments', comments, 'teacher', updated_by) "
        f"FROM assignment_published_comments WHERE submission_id='{submission_id}';"
    )
    return json.loads(reply) if reply else None


def grade_state(detail):
    return {
        "reviewed_at": detail["reviewed_at"],
        "feedback": [
            (f["score"], f["grading_source"], f["needs_correction"], f["round"], f["confirmed_at"])
            for f in detail["feedback"]
        ],
    }


def check_generation(api, teacher, student, other_teacher, metrics, path, submission, questions, answers):
    endpoint = path + "/comment-draft"
    before = metrics()
    for method, body in (
        ("comment-draft", None),
        ("comments", {"revision": 0, "comments": ["教师反馈一", "教师反馈二"]}),
    ):
        api.request("POST", path + "/" + method, body, status=401)
        api.request("POST", path + "/" + method, body, token=student, status=403)
        api.request("POST", path + "/" + method, body, token=other_teacher, status=404)
        api.request("POST", "/api/submissions/" + uuid4().hex + "/" + method, body, token=teacher, status=404)
    api.request("POST", endpoint, {"comments": ["不接受客户端题目"]}, token=teacher, status=400)
    assert metrics()["chatCalls"] == before["chatCalls"]
    assert published_row(api, submission["id"]) is None

    student_before = api.request("GET", path, token=student)["data"]
    success = api.request("POST", endpoint, token=teacher)
    comments = success["data"]["comments"]
    assert comments == ["第 1 题可回顾计算步骤，再做一次验算。", "第 2 题可回顾计算步骤，再做一次验算。"]
    observed = metrics()
    assert observed["chatCalls"] == before["chatCalls"] + 1
    assert observed["calls"] == before["calls"]
    sent = observed["lastChat"]
    assert sent["max_tokens"] == 1000 and sent["temperature"] == 0 and sent["stream"] is True
    assert [message["role"] for message in sent["messages"]] == ["system", "user"]
    assert "assignment-comment-v1" in sent["messages"][0]["content"]
    fields = json.loads(sent["messages"][1]["content"])
    assert set(fields) == {"questions"}
    assert fields["questions"] == [
        {"number": 1, "question": questions[0]["prompt"][:280], "answer": answers[0], "score": 100},
        {"number": 2, "question": questions[1]["prompt"], "answer": answers[1], "score": 0},
    ]
    assert not {"user", "tools", "tool_choice"} & set(sent)
    assert "student_a" not in json.dumps(fields) and submission["id"] not in json.dumps(fields)
    assert questions[0]["expected_answer"] not in json.dumps(fields)
    assert published_row(api, submission["id"]) is None
    assert api.request("GET", path, token=student)["data"] == student_before

    audited = api.sql(
        "SELECT event FROM audit_events "
        f"WHERE JSON_UNQUOTE(JSON_EXTRACT(event,'$.request_id'))='{success['request_id']}';"
    )
    entry = json.loads(audited)
    assert entry["object_type"] == "submission" and entry["object_id"] == submission["id"]
    assert entry["usage"]["prompt_version"] == "assignment-comment-v1"
    assert entry["usage"]["total_tokens"] == 80 and entry["duration_ms"] >= 0
    assert questions[0]["prompt"][:30] not in audited and comments[0] not in audited

    try:
        for calls, mode in enumerate(("comment-fail", "comment-malformed", "comment-wrong-count"), start=1):
            api.fixture(mode)
            api.request("POST", endpoint, token=teacher, status=503)
            assert metrics()["chatCalls"] == observed["chatCalls"] + calls
    finally:
        api.fixture()
    assert published_row(api, submission["id"]) is None
    assert api.request("GET", path, token=student)["data"] == student_before
    return student_before


def check_independent_release(api, teacher, student, path, submission, original, metrics):
    endpoint = path + "/comments"
    submission_id = submission["id"]
    teacher_id = api.request("GET", "/api/me", token=teacher)["data"]["id"]
    before = metrics()["chatCalls"]
    teacher_comments = ["进位计算正确，请用另一种方法复核。", "先核对个位借位，再算十位。"]
    request = {"revision": 0, "comments": teacher_comments}
    api.sql("RENAME TABLE audit_events TO audit_events_comment_backup;")
    try:
        api.request("POST", endpoint, request, token=teacher, status=503)
        assert published_row(api, submission_id) is None
    finally:
        api.sql("RENAME TABLE audit_events_comment_backup TO audit_events;")
    assert api.request("GET", path, token=student)["data"] == original

    first = api.request("POST", endpoint, request, token=teacher)
    assert first["data"]["revision"] == 1
    assert api.request("POST", endpoint, request, token=teacher)["data"]["revision"] == 1
    assert published_row(api, submission_id) == {"revision": 1, "comments": teacher_comments, "teacher": teacher_id}
    audit_count = api.sql(
        "SELECT COUNT(*) FROM audit_events WHERE operation='POST /api/submissions/comments' AND http_status=200 "
        f"AND JSON_UNQUOTE(JSON_EXTRACT(event,'$.object_id'))='{submission_id}';"
    )
    assert audit_count == "1"
    student_detail = api.request("GET", path, token=student)["data"]
    assert student_detail["comment_revision"] == 1
    assert [f["teacher_comment"] for f in student_detail["feedback"]] == teacher_comments
    assert grade_state(student_detail) == grade_state(original)
    mistakes = api.request(
        "GET", "/api/mistakes?assignment_id=" + submission["assignment_id"], token=student,
    )["data"]["items"]
    assert len(mistakes) == 1
    assert mistakes[0]["teacher_comment"] == teacher_comments[1] and mistakes[0]["status"] == "pending"

    stale = {"revision": 0, "comments": ["另一位教师已编辑", teacher_comments[1]]}
    api.request("POST", endpoint, stale, token=teacher, status=409)
    for comments in ([" ", teacher_comments[1]], teacher_comments[:1], ["字" * 301, teacher_comments[1]]):
        api.request("POST", endpoint, {"revision": 1, "comments": comments}, token=teacher, status=400)
    assert api.request("GET", path, token=student)["data"] == student_detail
    revision_two = ["字" * 300, teacher_comments[1]]
    updated = api.request("POST", endpoint, {"revision": 1, "comments": revision_two}, token=teacher)
    assert updated["data"]["revision"] == 2
    assert published_row(api, submission_id) == {"revision": 2, "comments": revision_two, "teacher": teacher_id}
    assert grade_state(api.request("GET", path, token=student)["data"]) == grade_state(original)
    assert metrics()["chatCalls"] == before
    api.request("POST", path + "/questions/2/correction", {"answer": "25"}, token=student)
    corrected = api.request("GET", path, token=student)["data"]["feedback"][1]
    assert corrected["correction"] == "25" and corrected["score"] == 0
    assert corrected["teacher_comment"] == teacher_comments[1]


def check_mixed_review(api, teacher, student, metrics):
    explanation = "差与减数相加。" * 50
    path, submission = create_submission(
        api, teacher, student, "数学计算与验算评语验证",
        [math_question("计算 3 + 2", "5"), {"prompt": "说明验算步骤", "rubric": "说明关系"}],
        ["5", explanation],
    )
    assert submission["reviewed_at"] is None
    before = metrics()["chatCalls"]
    draft_comments = api.request("POST", path + "/comment-draft", token=teacher)["data"]["comments"]
    fields = json.loads(metrics()["lastChat"]["messages"][1]["content"])["questions"]
    assert metrics()["chatCalls"] == before + 1
    assert fields == [
        {"number": 1, "question": "计算 3 + 2", "answer": "5", "score": 100},
        {"number": 2, "question": "说明验算步骤", "answer": explanation[:280]},
    ]
    assert len(draft_comments) == 2
    comments = ["计算正确，记录下验算方法。", "已经说明数量关系，请补上对应算式。"]
    api.request("POST", path + "/comments", {"revision": 0, "comments": comments}, token=teacher, status=409)
    grades = api.request("GET", path, token=teacher)["data"]["suggested_marks"]
    marks = [grades[0], {"score": 80, "comment": "过程基本正确。"}]
    review = {"marks": marks, "teacher_comments": comments}
    api.sql("RENAME TABLE audit_events TO audit_events_comment_review_backup;")
    try:
        api.request("POST", path + "/review", review, token=teacher, status=503)
        assert published_row(api, submission["id"]) is None
    finally:
        api.sql("RENAME TABLE audit_events_comment_review_backup TO audit_events;")
    pending = api.request("GET", path, token=student)["data"]
    assert pending["reviewed_at"] is None and not pending["feedback"]
    api.request("POST", path + "/review", review, token=teacher)
    api.request("POST", path + "/review", review, token=teacher)
    final = api.request("GET", path, token=student)["data"]
    assert final["reviewed_at"] and final["comment_revision"] == 1
    assert [(f["score"], f["grading_source"], f["teacher_comment"]) for f in final["feedback"]] == [
        (100, "system", comments[0]),
        (80, "teacher", comments[1]),
    ]
    assert metrics()["chatCalls"] == before + 1


def verify_assignment_comments(api, teacher, student, other_teacher, metrics):
    questions = [
        math_question("计算 27 + 18。" + "随后验算。" * 70, "00045"),
        math_question("计算 52 − 27。", "25"),
    ]
    answers = ["45", "35"]
    path, submission = create_submission(api, teacher, student, "两位数加减法评语验证", questions, answers)
    original = check_generation(api, teacher, student, other_teacher, metrics, path, submission, questions, answers)
    assert [(f["score"], f["grading_source"]) for f in original["feedback"]] == [
        (100, "system"), (0, "system"),
    ]
    check_independent_release(api, teacher, student, path, submission, original, metrics)
    check_mixed_review(api, teacher, student, metrics)
    return {
        "model": "fixture",
        "model_requests_per_draft": 1,
        "unauthorized_model_requests": 0,
        "student_draft_visibility": False,
        "malformed_or_unavailable_model_returned_503": True,
        "published_teacher_comments_visible_in_mistakes": True,
        "standalone_release_preserved_system_scores": [100, 0],
        "combined_review_scores": [100, 80],
        "same_body_replay_read_back_revision": 1,
        "stale_write_returned_409": True,
        "audit_failure_rolled_back_standalone_and_combined_release": True,
    }
