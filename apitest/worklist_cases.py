"""Verify worklist scope, pagination, and transitions against isolated MySQL."""

from uuid import uuid4

from math_grading_cases import draft, publish


WORKLIST = "/api/assignments/worklist"
QUEUES = ("to_review", "to_confirm", "to_submit")


def worklist(api, token, query="?limit=100"):
    return api.request("GET", WORKLIST + query, token=token)["data"]


def item_in(data, queue, field, value):
    matches = [item for item in data[queue] if item[field] == value]
    assert len(matches) <= 1, (queue, field)
    return next(iter(matches), None)


def verify_worklist_pagination(api, token):
    full = worklist(api, token)
    first = worklist(api, token, "?limit=1&offset=0")
    second = worklist(api, token, "?limit=1&offset=1")
    past_end = max(full[queue + "_total"] for queue in QUEUES) + 1
    empty = worklist(api, token, "?limit=1&offset=" + str(past_end))
    for queue in QUEUES:
        total = queue + "_total"
        questions = queue + "_question_total"
        assert len(full[queue]) == min(100, full[total]), queue
        assert full[total] == first[total] == second[total] == empty[total], queue
        assert full[questions] == first[questions] == second[questions] == empty[questions], queue
        if full[total] <= 100:
            assert full[questions] == sum(row["question_count"] for row in full[queue]), queue
        assert first[queue] == full[queue][:1] and second[queue] == full[queue][1:2], queue
        assert empty[queue] == [], queue


def verify_worklists(api, teacher, student, other_teacher, other_student):
    api.request("GET", WORKLIST, status=401)
    for invalid in ("?limit=0", "?limit=101", "?offset=-1", "?limit=1&limit=2", "?class_id=b"):
        api.request("GET", WORKLIST + invalid, token=student, status=400)

    questions = [
        {"prompt": "说明如何算两位数加法。", "rubric": "说明个位进位。"},
        {"prompt": "说明如何验算减法。", "rubric": "说明被减数、减数与差的关系。"},
    ]
    manual = draft("待办流程练习", questions)
    open_a = draft("加法巩固", questions)
    draft_a = draft("验算草稿", questions)
    expired = draft("已截止练习", questions)
    open_b = draft("B 班本周作业", questions)
    path = publish(api, teacher, manual)
    publish(api, teacher, open_a)
    api.request("POST", "/api/assignments", draft_a, token=teacher)
    publish(api, teacher, expired)
    path_b = publish(api, other_teacher, open_b)
    api.sql(f"UPDATE assignments SET due_at=UTC_TIMESTAMP(6) WHERE id='{expired['id']}';")

    view = worklist(api, student)
    assert view["to_review"] == view["to_confirm"] == []
    assert view["to_review_total"] == view["to_confirm_total"] == 0
    assert view["to_review_question_total"] == view["to_confirm_question_total"] == 0
    visible = {row["assignment_id"] for row in view["to_submit"]}
    assert {manual["id"], open_a["id"]} <= visible
    assert item_in(view, "to_submit", "assignment_id", manual["id"])["question_count"] == 2
    assert not {draft_a["id"], expired["id"], open_b["id"]} & visible
    assert all("submission_id" not in row and "student" not in row for row in view["to_submit"])
    assert item_in(worklist(api, other_student), "to_submit", "assignment_id", open_b["id"])
    verify_worklist_pagination(api, student)

    answers = {"answers": ["个位和满十就进位。", "把差和减数相加。"]}
    submitted = api.request("POST", path + "/submissions", answers, token=student)["data"]
    submitted_b = api.request("POST", path_b + "/submissions", answers, token=other_student)["data"]
    sid = submitted["id"]
    detail = "/api/submissions/" + sid
    after_submit = worklist(api, student)
    assert not item_in(after_submit, "to_submit", "assignment_id", manual["id"])
    assert after_submit["to_submit_total"] == view["to_submit_total"] - 1
    assert after_submit["to_submit_question_total"] == view["to_submit_question_total"] - 2
    teacher_view = worklist(api, teacher)
    assert teacher_view["to_submit"] == [] and teacher_view["to_submit_total"] == 0
    assert teacher_view["to_submit_question_total"] == 0
    pending = item_in(teacher_view, "to_review", "submission_id", sid)
    assert pending["assignment_id"] == manual["id"] and pending["student"] == "student_a"
    assert pending["question_count"] == 2
    assert not item_in(teacher_view, "to_review", "submission_id", submitted_b["id"])
    assert not item_in(worklist(api, other_teacher), "to_review", "submission_id", sid)
    verify_worklist_pagination(api, teacher)

    marks = [{"score": 60, "comment": "补充步骤。", "needs_correction": True, "reason": "步骤不完整"}] * 2
    api.request("POST", detail + "/review", {"marks": marks}, token=teacher)
    assert not item_in(worklist(api, teacher), "to_review", "submission_id", sid)
    reviewed_view = worklist(api, teacher)
    assert reviewed_view["to_review_question_total"] == teacher_view["to_review_question_total"] - 2
    assert not item_in(reviewed_view, "to_confirm", "submission_id", sid)

    own_book = api.request("GET", "/api/mistakes?assignment_id=" + manual["id"], token=student)["data"]
    assert own_book["counts"]["all"] == own_book["counts"]["pending"] == 2
    clone_id = uuid4().hex
    clone_name = "worklist_observer_" + clone_id[:8]
    api.sql(
        "INSERT INTO users(id,username,password_hash,role,class_id,active,created_at) "
        f"SELECT '{clone_id}','{clone_name}',password_hash,role,class_id,1,UTC_TIMESTAMP(6) "
        "FROM users WHERE username='student_a';"
    )
    try:
        peer = api.request("POST", "/api/auth/login", {
            "username": clone_name, "password": api.passwords["student_a"],
        })["data"]["access_token"]
        assert item_in(worklist(api, peer), "to_submit", "assignment_id", manual["id"])
        peer_book = api.request("GET", "/api/mistakes?assignment_id=" + manual["id"], token=peer)["data"]
        assert peer_book["items"] == [] and peer_book["pending"] == 0
        assert peer_book["counts"].keys() == own_book["counts"].keys()
        assert all(value == 0 for value in peer_book["counts"].values())
    finally:
        api.sql(f"DELETE FROM users WHERE id='{clone_id}';")

    for number in (1, 2):
        api.request("POST", f"{detail}/questions/{number}/correction", {
            "answer": "补上计算关系和过程。", "round": 1,
        }, token=student)
    waiting_view = worklist(api, teacher)
    waiting = item_in(waiting_view, "to_confirm", "submission_id", sid)
    assert waiting["correction_count"] == waiting["question_count"] == 2
    assert waiting_view["to_confirm_question_total"] == reviewed_view["to_confirm_question_total"] + 2
    assert not item_in(worklist(api, other_teacher), "to_confirm", "submission_id", sid)
    verify_worklist_pagination(api, teacher)

    api.request("POST", detail + "/questions/1/confirm", {"round": 1}, token=teacher)
    partially_confirmed = worklist(api, teacher)
    item = item_in(partially_confirmed, "to_confirm", "submission_id", sid)
    assert item["correction_count"] == item["question_count"] == 1
    assert partially_confirmed["to_confirm_question_total"] == waiting_view["to_confirm_question_total"] - 1
    api.request("POST", detail + "/questions/2/return", {
        "round": 1, "reason": "请写出验算算式。",
    }, token=teacher)
    after_return = worklist(api, teacher)
    assert not item_in(after_return, "to_confirm", "submission_id", sid)
    assert after_return["to_confirm_question_total"] == reviewed_view["to_confirm_question_total"]

    return {
        "roles_isolated": True,
        "drafts_and_expired_excluded": True,
        "different_student_same_class_still_has_to_submit": True,
        "pagination_retains_totals_when_page_is_empty": True,
        "submission_leaves_worklist_after_review": True,
        "correction_count_tracks_current_rounds": [2, 1, 0],
        "question_totals_match_role_scope_and_pages": True,
        "same_class_peer_mistake_counts_are_zero": True,
    }
