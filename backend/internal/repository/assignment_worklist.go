package repository

import (
	"context"
	"database/sql"
	"time"

	"campusclaw-plus/internal/domain"
)

const worklistSubmissions = ` FROM assignment_submissions s
	JOIN assignments a ON a.id=s.assignment_id AND a.class_id=s.class_id
	JOIN users learner ON learner.id=s.created_by AND learner.class_id=s.class_id`

const worklistToReview = worklistSubmissions + `
	LEFT JOIN assignment_grading_results g ON g.submission_id=s.id AND g.class_id=s.class_id
	WHERE s.class_id=? AND s.reviewed_at IS NULL`

// Each automatic mark contains a score, including marks worth zero points.
const reviewQuestionCount = `JSON_LENGTH(s.answers)-(
	SELECT COUNT(*) FROM JSON_TABLE(COALESCE(g.automatic_marks,JSON_ARRAY()), '$[*]'
		COLUMNS(marked INT EXISTS PATH '$.score')) AS auto_mark WHERE auto_mark.marked=1
)`

const worklistToConfirm = worklistSubmissions + `
	JOIN LATERAL (
		SELECT COUNT(*) AS question_count,MIN(f.updated_at) AS earliest
		FROM assignment_feedback f
		WHERE f.submission_id=s.id AND f.class_id=s.class_id
		AND f.needs_correction=TRUE AND f.correction IS NOT NULL AND f.confirmed_at IS NULL
	) waiting ON waiting.question_count>0
	WHERE s.class_id=? AND s.reviewed_at IS NOT NULL`

const worklistToSubmit = ` FROM assignments a
	WHERE a.class_id=? AND a.published_at IS NOT NULL AND a.due_at>?
	AND NOT EXISTS (
		SELECT 1 FROM assignment_submissions s
		WHERE s.assignment_id=a.id AND s.class_id=a.class_id AND s.created_by=?
	)`

func (m *MySQL) Worklist(ctx context.Context, u domain.Identity, page domain.Page) (domain.AssignmentWorklist, error) {
	if u.Role != "teacher" && u.Role != "student" {
		return domain.AssignmentWorklist{}, domain.ErrForbidden
	}

	out := domain.AssignmentWorklist{
		ToReview:  []domain.AssignmentWorkItem{},
		ToConfirm: []domain.AssignmentWorkItem{},
		ToSubmit:  []domain.AssignmentWorkItem{},
	}
	tx, err := m.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return out, err
	}
	defer tx.Rollback()

	if u.Role == "teacher" {
		const columns = "SELECT a.id,a.title,a.due_at,s.id,learner.username,"
		out.ToReview, out.ToReviewTotal, out.ToReviewQuestionTotal, err = readWorklistPage(ctx, tx, page,
			"SELECT COUNT(*),COALESCE(SUM("+reviewQuestionCount+"),0)"+worklistToReview,
			columns+reviewQuestionCount+worklistToReview+" ORDER BY s.created_at,s.id",
			[]any{u.ClassID}, scanWorklistSubmission)
		if err != nil {
			return out, err
		}
		out.ToConfirm, out.ToConfirmTotal, out.ToConfirmQuestionTotal, err = readWorklistPage(ctx, tx, page,
			"SELECT COUNT(*),COALESCE(SUM(waiting.question_count),0)"+worklistToConfirm,
			columns+"waiting.question_count"+worklistToConfirm+" ORDER BY waiting.earliest,s.id",
			[]any{u.ClassID}, scanWorklistCorrection)
	} else {
		// Use the same database time for both queries, including at a deadline boundary.
		var now time.Time
		if err := tx.QueryRowContext(ctx, "SELECT UTC_TIMESTAMP(6)").Scan(&now); err != nil {
			return out, err
		}
		out.ToSubmit, out.ToSubmitTotal, out.ToSubmitQuestionTotal, err = readWorklistPage(ctx, tx, page,
			"SELECT COUNT(*),COALESCE(SUM(JSON_LENGTH(a.questions)),0)"+worklistToSubmit,
			"SELECT a.id,a.title,a.due_at,JSON_LENGTH(a.questions)"+worklistToSubmit+" ORDER BY a.due_at,a.id",
			[]any{u.ClassID, now, u.ID}, scanWorklistAssignment)
	}
	if err != nil {
		return out, err
	}
	return out, tx.Commit()
}

func readWorklistPage(ctx context.Context, tx *sql.Tx, page domain.Page, countQuery, pageQuery string,
	args []any, scan func(scanner) (domain.AssignmentWorkItem, error),
) ([]domain.AssignmentWorkItem, int, int, error) {
	var total, questions int
	if err := tx.QueryRowContext(ctx, countQuery, args...).Scan(&total, &questions); err != nil {
		return nil, 0, 0, err
	}
	rows, err := tx.QueryContext(ctx, pageQuery+" LIMIT ? OFFSET ?", append(args, page.Limit, page.Offset)...)
	if err != nil {
		return nil, 0, 0, err
	}
	items, err := collectRows(rows, scan)
	return items, total, questions, err
}

func scanWorklistSubmission(row scanner) (domain.AssignmentWorkItem, error) {
	var item domain.AssignmentWorkItem
	err := row.Scan(&item.AssignmentID, &item.Title, &item.DueAt, &item.SubmissionID, &item.Student, &item.QuestionCount)
	return item, err
}

func scanWorklistCorrection(row scanner) (domain.AssignmentWorkItem, error) {
	item, err := scanWorklistSubmission(row)
	item.CorrectionCount = item.QuestionCount
	return item, err
}

func scanWorklistAssignment(row scanner) (domain.AssignmentWorkItem, error) {
	var item domain.AssignmentWorkItem
	err := row.Scan(&item.AssignmentID, &item.Title, &item.DueAt, &item.QuestionCount)
	return item, err
}
