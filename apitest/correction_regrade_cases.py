"""Scenarios for exact correction grading, history and manual fallback."""

from urllib.parse import urlencode

from math_grading_cases import draft, math_question, publish


def assert_counts(book, **expected):
    states = dict.fromkeys(("pending", "submitted", "returned_once", "returned_again", "confirmed"), 0)
    states.update(expected)
    assert book["counts"] == {"all": sum(states.values()), **states}, book["counts"]


def verify_correction_regrade(api, teacher, student, other_student):
    payload = draft("数学订正复判", [
        math_question("写出与 0.5 等值的分数", "0.5"),
        math_question("解 x + 2 = 5", "x=3"),
        math_question("计算 52 − 27", "25"),
        math_question("计算 74 − 38", "36"),
    ])
    paper = publish(api, teacher, payload)
    submission = api.request("POST", paper + "/submissions", {
        "answers": ["1/4", "x=4", "35", "46"],
    }, token=student)["data"]
    path = "/api/submissions/" + submission["id"]

    def correct(number, round_number, answer, token=student, status=200):
        return api.request("POST", f"{path}/questions/{number}/correction", {
            "round": round_number, "answer": answer,
        }, token=token, status=status).get("data", {})

    def book(token=student, **filters):
        query = urlencode({"assignment_id": payload["id"], **filters})
        return api.request("GET", "/api/mistakes?" + query, token=token)["data"]

    initial = book(limit=1)
    assert_counts(initial, pending=4)
    assert len(initial["items"]) == 1
    assert initial["pending"] >= 4
    foreign = book(token=other_student)
    assert foreign["items"] == []
    assert_counts(foreign)
    api.request("GET", "/api/mistakes", token=teacher, status=403)
    api.request("POST", path + "/questions/1/correction", {"answer": "2/4"}, status=401)
    correct(1, 1, "2/4", other_student, status=404)
    before = api.request("GET", path, token=student)["data"]["feedback"][0]
    assert before["score"] == 0 and before["confirmed_at"] is None
    api.sql("RENAME TABLE audit_events TO audit_events_regrade_backup;")
    try:
        correct(1, 1, "2/4", status=503)
        decisions = api.sql(f"SELECT COUNT(*) FROM assignment_correction_decisions WHERE submission_id='{submission['id']}';")
        assert decisions == "0"
    finally:
        api.sql("RENAME TABLE audit_events_regrade_backup TO audit_events;")
    assert api.request("GET", path, token=student)["data"]["feedback"][0] == before

    assert correct(1, 1, "2/4")["outcome"] == "passed"
    assert correct(1, 1, "2/4")["outcome"] == "passed"
    assert correct(2, 1, "x=4")["outcome"] == "returned"
    first_book = book(status="returned_once")
    assert_counts(first_book, pending=2, returned_once=1, confirmed=1)
    first = first_book["items"]
    assert len(first) == 1 and first[0]["number"] == 2
    assert first[0]["history"][0]["source"] == "system"
    assert correct(2, 2, "x=5")["outcome"] == "returned"
    assert correct(2, 2, "x=5")["outcome"] == "returned"
    correct(2, 1, "x=9", status=409)
    repeated_book = book(status="returned_again")
    assert_counts(repeated_book, pending=2, returned_again=1, confirmed=1)
    assert repeated_book["pending"] == first_book["pending"] == initial["pending"] - 1
    assert book(status="confirmed", limit=1, offset=100)["counts"] == repeated_book["counts"]
    matched = book(reason="标准答案", status="returned", limit=1)
    assert matched["counts"] == repeated_book["counts"] and len(matched["items"]) == 1
    unmatched = book(reason="此错因不匹配", status="returned", limit=1)
    assert not unmatched["items"] and unmatched["pending"] == initial["pending"] - 1
    assert_counts(unmatched)
    returned = repeated_book["items"]
    assert len(returned) == 1 and returned[0]["number"] == 2
    assert [row["answer"] for row in returned[0]["history"]] == ["x=4", "x=5"]
    assert correct(2, 3, "3")["outcome"] == "passed"
    passed = book(status="confirmed", limit=1)
    assert_counts(passed, pending=2, confirmed=2)
    assert passed["pending"] == initial["pending"] - 2

    assert correct(3, 1, "先借位再计算，结果是 25。")["outcome"] == "pending_review"
    submitted_book = book(status="submitted")
    assert_counts(submitted_book, pending=1, submitted=1, confirmed=2)
    pending = submitted_book["items"]
    assert len(pending) == 1 and pending[0]["number"] == 3
    api.request("POST", path + "/questions/3/confirm", {"round": 1}, token=teacher)
    for round_number in range(1, 10):
        assert correct(4, round_number, "26")["outcome"] == "returned"
    assert correct(4, 10, "26")["outcome"] == "pending_review"
    correct(4, 11, "36", status=400)
    pending = book(status="submitted")["items"]
    assert len(pending) == 1 and pending[0]["number"] == 4 and pending[0]["round"] == 10
    assert len(pending[0]["history"]) == 9

    confirmed = {item["number"]: item for item in book(status="confirmed")["items"]}
    assert confirmed[1]["correction_source"] == "system"
    assert confirmed[2]["correction_source"] == "system" and len(confirmed[2]["history"]) == 2
    assert confirmed[3]["correction_source"] == "teacher"
    detail = api.request("GET", path, token=student)["data"]
    assert [question["score"] for question in detail["feedback"]] == [0, 0, 0, 0]
    assert detail["answers"] == ["1/4", "x=4", "35", "46"]
    return {
        "automatic_pass_and_return": True,
        "returned_retry_has_one_history_row": True,
        "unsupported_text_and_round_limit_fall_back_to_teacher": True,
        "audit_failure_rolled_back": True,
        "precise_mistake_counts_through_transitions": True,
        "counts_apply_reason_not_status_or_pagination": True,
        "original_scores": [0, 0, 0, 0],
    }
