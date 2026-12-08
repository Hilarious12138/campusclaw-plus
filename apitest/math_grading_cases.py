"""Replay math assignment scenarios on the isolated application database."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from uuid import uuid4


def math_question(prompt, answer):
    return {"prompt": prompt, "grading_mode": "math_exact", "expected_answer": answer}


def draft(title, questions):
    return {
        "id": uuid4().hex,
        "title": title,
        "due_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
        "questions": questions,
    }


def publish(api, teacher, payload):
    path = "/api/assignments/" + payload["id"]
    api.request("POST", "/api/assignments", payload, token=teacher)
    published = api.request("POST", path + "/publish", token=teacher)["data"]
    assert published["published_at"]
    return path


def assert_redacted(assignment):
    assert all("expected_answer" not in question for question in assignment["questions"])


def assert_no_submission(api, assignment_id):
    counts = api.sql(f"""SELECT
 (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id='{assignment_id}'),
 (SELECT COUNT(*) FROM assignment_grading_results g JOIN assignment_submissions s
    ON g.submission_id=s.id WHERE s.assignment_id='{assignment_id}'),
 (SELECT COUNT(*) FROM assignment_feedback f JOIN assignment_submissions s
    ON f.submission_id=s.id WHERE s.assignment_id='{assignment_id}');""")
    assert counts.split() == ["0", "0", "0"]


def verify_automatic(api, teacher, student, other_student):
    payload = draft("分数和一步方程", [
        math_question("写出与 0.5 相等的分数", "0.5"),
        math_question("解 x + 2 = 5", "x=3"),
    ])
    path = publish(api, teacher, payload)
    assignment_id = payload["id"]
    listing = api.request("GET", "/api/assignments?limit=100", token=student)["data"]
    assert_redacted(next(item for item in listing if item["id"] == assignment_id))
    details = api.request("GET", path, token=student)["data"]
    assert_redacted(details)
    assert [q["grading_mode"] for q in details["questions"]] == ["math_exact", "math_exact"]
    assert api.request("GET", path, token=teacher)["data"]["questions"][1]["expected_answer"] == "x=3"
    api.request("GET", path, token=other_student, status=404)

    submissions = path + "/submissions"
    api.request("POST", submissions, {"answers": []}, token=student, status=400)
    api.request("POST", submissions, {"answers": ["2/4"]}, token=student, status=400)
    assert_no_submission(api, assignment_id)
    answers = {"answers": ["2/4", "x=4"]}
    api.sql("RENAME TABLE audit_events TO audit_events_math_grading_backup;")
    try:
        api.request("POST", submissions, answers, token=student, status=503)
        assert_no_submission(api, assignment_id)
    finally:
        api.sql("RENAME TABLE audit_events_math_grading_backup TO audit_events;")

    def submit():
        return api.request("POST", submissions, answers, token=student)["data"]

    with ThreadPoolExecutor(max_workers=2) as executor:
        replays = [executor.submit(submit) for _ in range(2)]
        first, second = (future.result() for future in replays)
    submission_id = first["id"]
    assert second["id"] == submission_id
    assert first["reviewed_at"] and second["reviewed_at"]
    assert api.sql(f"SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id='{assignment_id}';") == "1"
    assert api.sql(f"SELECT COUNT(*) FROM assignment_feedback WHERE submission_id='{submission_id}';") == "2"
    version = api.sql(f"SELECT rule_version FROM assignment_grading_results WHERE submission_id='{submission_id}';")
    assert version == "math-exact-v1"

    detail = api.request("GET", "/api/submissions/" + submission_id, token=student)["data"]
    assert_redacted(detail["assignment"])
    assert "suggested_marks" not in detail
    assert [(item["score"], item["grading_source"]) for item in detail["feedback"]] == [
        (100, "system"), (0, "system"),
    ]
    assert [item["needs_correction"] for item in detail["feedback"]] == [False, True]
    mistakes = api.request("GET", "/api/mistakes?assignment_id=" + assignment_id, token=student)["data"]["items"]
    assert len(mistakes) == 1 and mistakes[0]["status"] == "pending"
    assert (mistakes[0]["number"], mistakes[0]["answer"], mistakes[0]["grading_source"]) == (2, "x=4", "system")
    question = "/api/submissions/" + submission_id + "/questions/2"
    api.request("POST", question + "/correction", {"answer": "x=3"}, token=student)
    api.request("POST", question + "/confirm", token=teacher)
    confirmed = api.request(
        "GET", "/api/mistakes?assignment_id=" + assignment_id + "&status=confirmed", token=student,
    )["data"]["items"]
    assert len(confirmed) == 1 and confirmed[0]["correction"] == "x=3"


def verify_mixed_review(api, teacher, student):
    payload = draft("计算与验算", [
        math_question("计算 3 + 2", "5"),
        math_question("计算 4 − 1", "3"),
        {"prompt": "说明怎样用加法验算", "rubric": "说明差加减数等于被减数"},
    ])
    path = publish(api, teacher, payload)
    before_submit = api.request("GET", "/api/assignments/worklist?limit=100", token=teacher)["data"]
    submission = api.request("POST", path + "/submissions", {
        "answers": ["４", "算出的差是 3。", "差与减数相加。"],
    }, token=student)["data"]
    assert submission["reviewed_at"] is None
    detail = "/api/submissions/" + submission["id"]
    teacher_detail = api.request("GET", detail, token=teacher)["data"]
    suggested, second, third = teacher_detail["suggested_marks"]
    assert suggested["score"] == 0 and second is None and third is None
    worklist = api.request("GET", "/api/assignments/worklist?limit=100", token=teacher)["data"]
    work_item = next(item for item in worklist["to_review"] if item["submission_id"] == submission["id"])
    assert work_item["question_count"] == 2
    assert worklist["to_review_question_total"] == before_submit["to_review_question_total"] + 2
    student_detail = api.request("GET", detail, token=student)["data"]
    assert "suggested_marks" not in student_detail and not student_detail["feedback"]
    assert_redacted(student_detail["assignment"])

    review = detail + "/review"
    scores = [
        {**suggested, "score": 7, "comment": "改写将被忽略"},
        {"score": 100, "comment": "答案正确，保留计算说明。"},
        {"score": 90, "comment": "可补上完整的验算等式。"},
    ]
    api.request("POST", review, {"marks": []}, token=teacher, status=400)
    api.request("POST", review, {"marks": [scores[0], {"comment": "遗漏分数"}, scores[2]]}, token=teacher, status=400)
    api.request("POST", review, {"marks": [scores[0], {**scores[1], "score": 101}, scores[2]]}, token=teacher, status=400)
    assert api.sql(f"SELECT COUNT(*) FROM assignment_feedback WHERE submission_id='{submission['id']}';") == "0"
    api.request("POST", review, {"marks": scores}, token=teacher)
    api.request("POST", review, {"marks": scores}, token=teacher)
    final = api.request("GET", detail, token=student)["data"]
    assert final["reviewed_at"] and "suggested_marks" not in final
    assert_redacted(final["assignment"])
    assert [(item["score"], item["grading_source"]) for item in final["feedback"]] == [
        (0, "system"), (100, "teacher"), (90, "teacher"),
    ]
    assert final["feedback"][0]["comment"] == suggested["comment"]


def verify_math_grading(api, teacher, student, other_student):
    for expected in ("1/0", "1+2", "1" * 65):
        payload = draft("不合法的数学答案", [math_question("填写答案", expected)])
        api.request("POST", "/api/assignments", payload, token=teacher, status=400)
        assert api.sql(f"SELECT COUNT(*) FROM assignments WHERE id='{payload['id']}';") == "0"
    verify_automatic(api, teacher, student, other_student)
    verify_mixed_review(api, teacher, student)
    return {
        "automatic_scores": [100, 0],
        "rule_version": "math-exact-v1",
        "equivalent_fraction_and_fullwidth_integer_accepted": True,
        "student_expected_answer_redacted": True,
        "distinct_submissions_after_retry": 1,
        "automatic_grading_rolled_back_with_audit_failure": True,
        "wrong_answer_corrected_and_confirmed": True,
        "mixed_scores": [0, 100, 90],
        "mixed_sources": ["system", "teacher", "teacher"],
        "mixed_worklist_excludes_system_zero_mark": True,
        "system_mark_preserved_during_teacher_review": True,
    }
