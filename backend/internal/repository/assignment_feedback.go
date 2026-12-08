package repository

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sort"

	"campusclaw-plus/internal/domain"
)

const returnMatch = " WHERE h.submission_id=f.submission_id AND h.question_number=f.question_number AND h.class_id=f.class_id"
const returnScope = " FROM assignment_correction_returns h" + returnMatch
const returnDecisionJoin = " LEFT JOIN assignment_correction_decisions d ON d.submission_id=h.submission_id AND d.question_number=h.question_number AND d.round_number=h.round_number AND d.class_id=h.class_id AND d.outcome='returned'"
const historyFields = `COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT('round',h.round_number,'answer',h.answer,'reason',h.reason,'returned_at',DATE_FORMAT(h.returned_at,'%Y-%m-%dT%H:%i:%s.%fZ'),'source',IF(d.submission_id IS NULL,'teacher','system'))) FROM assignment_correction_returns h` + returnDecisionJoin + returnMatch + "),JSON_ARRAY())"
const correctionSource = "CASE WHEN f.confirmed_at IS NULL THEN '' WHEN f.confirmed_by IS NOT NULL THEN 'teacher' ELSE 'system' END"
const gradingJoin = " LEFT JOIN assignment_grading_results g ON g.submission_id=f.submission_id AND g.class_id=f.class_id"
const gradingSource = "CASE WHEN JSON_TYPE(JSON_EXTRACT(g.automatic_marks,CONCAT('$[',f.question_number-1,']')))='OBJECT' THEN 'system' ELSE 'teacher' END"
const commentsJoin = " LEFT JOIN assignment_published_comments p ON p.submission_id=f.submission_id AND p.class_id=f.class_id"
const teacherComment = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.comments,CONCAT('$[',f.question_number-1,']'))),'')"
const feedbackFields = "f.question_number,f.score,f.comment,f.needs_correction,f.reason,f.chunk_id,COALESCE(f.correction,''),f.confirmed_at," + historyFields + "," + gradingSource + "," + teacherComment + "," + correctionSource

const mistakeFrom = " FROM assignment_submissions s JOIN assignment_feedback f ON f.submission_id=s.id AND f.class_id=s.class_id"
const mistakeAssignmentJoin = " JOIN assignments a ON a.id=s.assignment_id AND a.class_id=s.class_id"
const mistakeOwnerScope = " WHERE s.class_id=? AND s.created_by=? AND f.needs_correction=TRUE"
const mistakeCategory = "CASE WHEN f.confirmed_at IS NOT NULL THEN 'confirmed' WHEN f.correction IS NOT NULL THEN 'submitted' " +
	"ELSE CASE (SELECT COUNT(*)" + returnScope + ") WHEN 0 THEN 'pending' WHEN 1 THEN 'returned_once' ELSE 'returned_again' END END"

func scanFeedback(row scanner, f *domain.Feedback, tail ...any) error {
	var history []byte
	targets := []any{&f.Number, &f.Score, &f.Comment, &f.NeedsCorrection, &f.Reason, &f.ChunkID, &f.Correction, &f.ConfirmedAt, &history, &f.GradingSource, &f.TeacherComment, &f.CorrectionSource}
	if err := row.Scan(append(targets, tail...)...); err != nil {
		return err
	}
	if err := json.Unmarshal(history, &f.History); err != nil {
		return err
	}
	sort.Slice(f.History, func(i, j int) bool { return f.History[i].Round < f.History[j].Round })
	f.Round = len(f.History) + 1
	if f.ConfirmedAt == nil && f.Correction == "" && len(f.History) > 0 {
		f.CorrectionSource = f.History[len(f.History)-1].Source
	}
	return nil
}

func submissionScope(u domain.Identity, id string) (string, []any) {
	where := " WHERE s.id=? AND s.class_id=?"
	args := []any{id, u.ClassID}
	if u.Role != "teacher" {
		where += " AND s.created_by=?"
		args = append(args, u.ID)
	}
	return where, args
}

func (m *MySQL) Submission(ctx context.Context, u domain.Identity, id string) (domain.SubmissionDetail, error) {
	var detail domain.SubmissionDetail
	tx, err := m.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return detail, err
	}
	defer tx.Rollback()
	where, args := submissionScope(u, id)
	var raw []byte
	err = tx.QueryRowContext(ctx, "SELECT "+submissionFields+",s.answers,COALESCE(p.revision,0) FROM assignment_submissions s JOIN users u ON u.id=s.created_by LEFT JOIN assignment_published_comments p ON p.submission_id=s.id AND p.class_id=s.class_id"+where, args...).Scan(&detail.ID, &detail.AssignmentID, &detail.Student, &detail.CreatedAt, &detail.ReviewedAt, &raw, &detail.CommentRevision)
	if err != nil {
		return detail, notFound(err)
	}
	if err = json.Unmarshal(raw, &detail.Answers); err != nil {
		return detail, err
	}
	detail.Assignment, err = scanVisibleAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=?", detail.AssignmentID, u.ClassID), u)
	if err != nil {
		return detail, err
	}
	if u.Role == "teacher" && detail.ReviewedAt == nil {
		detail.SuggestedMarks, err = findAutomaticMarks(ctx, tx, u, id)
		if err != nil {
			return detail, err
		}
	}
	rows, err := tx.QueryContext(ctx, "SELECT "+feedbackFields+" FROM assignment_feedback f"+gradingJoin+commentsJoin+" WHERE f.submission_id=? AND f.class_id=? ORDER BY f.question_number", id, u.ClassID)
	if err != nil {
		return detail, err
	}
	detail.Feedback, err = collectRows(rows, func(row scanner) (domain.Feedback, error) {
		var f domain.Feedback
		err := scanFeedback(row, &f)
		return f, err
	})
	if err != nil {
		return detail, err
	}
	return detail, tx.Commit()
}

func (m *MySQL) ReviewSubmission(ctx context.Context, u domain.Identity, id string, marks []domain.Mark, comments []string, a domain.Audit) error {
	where, args := submissionScope(u, id)
	return m.assignmentTx(ctx, func(tx *sql.Tx) error {
		var prior string
		var count int
		var reviewed bool
		err := tx.QueryRowContext(ctx, "SELECT s.review_hash,JSON_LENGTH(s.answers),s.reviewed_at IS NOT NULL FROM assignment_submissions s"+where+" FOR UPDATE", args...).Scan(&prior, &count, &reviewed)
		if err != nil {
			return notFound(err)
		}
		if comments != nil && len(comments) != count {
			return domain.ErrInvalid
		}
		if reviewed && prior == "" {
			return domain.ErrConflict
		}
		if count != len(marks) {
			if reviewed {
				return domain.ErrConflict
			}
			return domain.ErrInvalid
		}
		automatic, err := findAutomaticMarks(ctx, tx, u, id)
		if err != nil {
			return err
		}
		if len(automatic) != 0 && len(automatic) != count {
			return errors.New("stored marks do not match the submitted question count")
		}
		effective := append([]domain.Mark(nil), marks...)
		for i, mark := range automatic {
			if mark != nil {
				effective[i] = *mark
			}
		}
		// Keep the legacy review hash for requests that contain only marks.
		var review any = effective
		if comments != nil {
			review = struct {
				Marks    []domain.Mark
				Comments []string
			}{effective, comments}
		}
		raw, err := json.Marshal(review)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(raw)
		hash := hex.EncodeToString(sum[:])
		if reviewed {
			if prior != hash {
				return domain.ErrConflict
			}
			return nil
		}
		if err := publishAssignmentFeedback(ctx, tx, u, id, effective, hash); err != nil {
			return err
		}
		if comments != nil {
			if err := saveAssignmentComments(ctx, tx, u, id, 1, comments); err != nil {
				return err
			}
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", id)
	})
}

func publishAssignmentFeedback(ctx context.Context, tx *sql.Tx, u domain.Identity, id string, marks []domain.Mark, hash string) error {
	for i, mark := range marks {
		if mark.ChunkID != "" {
			var chunk string
			err := tx.QueryRowContext(ctx, "SELECT k.id FROM knowledge_chunks k JOIN materials m ON m.id=k.material_id AND m.class_id=k.class_id AND m.active_version=k.version WHERE k.id=? AND k.class_id=?", mark.ChunkID, u.ClassID).Scan(&chunk)
			if err != nil {
				return notFound(err)
			}
		}
		_, err := tx.ExecContext(ctx, "INSERT INTO assignment_feedback(submission_id,question_number,score,comment,needs_correction,reason,chunk_id,class_id,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))", id, i+1, mark.Score, mark.Comment, mark.NeedsCorrection, mark.Reason, mark.ChunkID, u.ClassID, u.ID)
		if err != nil {
			return err
		}
	}
	_, err := tx.ExecContext(ctx, "UPDATE assignment_submissions SET review_hash=?,reviewed_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6) WHERE id=? AND class_id=?", hash, id, u.ClassID)
	return err
}

func (m *MySQL) Mistakes(ctx context.Context, u domain.Identity, f domain.MistakeFilter) (domain.MistakePage, error) {
	var out domain.MistakePage
	if u.Role != "student" {
		return out, domain.ErrForbidden
	}
	tx, err := m.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	scope := mistakeOwnerScope
	args := []any{u.ClassID, u.ID}
	if f.AssignmentID != "" {
		scope += " AND s.assignment_id=?"
		args = append(args, f.AssignmentID)
	}
	if f.Reason != "" {
		scope += " AND LOCATE(?,f.reason)>0"
		args = append(args, f.Reason)
	}
	out.Counts, err = readMistakeCounts(ctx, tx, scope, args)
	if err != nil {
		return out, err
	}
	if f.AssignmentID != "" || f.Reason != "" {
		if err = tx.QueryRowContext(ctx, "SELECT COUNT(*)"+mistakeFrom+mistakeOwnerScope+" AND f.correction IS NULL",
			u.ClassID, u.ID).Scan(&out.Pending); err != nil {
			return out, err
		}
	} else {
		out.Pending = out.Counts.Pending + out.Counts.ReturnedOnce + out.Counts.ReturnedAgain
	}
	switch f.Status {
	case "returned":
		scope += " AND (" + mistakeCategory + ") IN ('returned_once','returned_again')"
	case "":
	default:
		scope += " AND (" + mistakeCategory + ")=?"
		args = append(args, f.Status)
	}
	const fields = "s.id,s.assignment_id,a.title," + mistakeCategory + ",JSON_UNQUOTE(JSON_EXTRACT(a.questions,CONCAT('$[',f.question_number-1,'].prompt'))),JSON_UNQUOTE(JSON_EXTRACT(s.answers,CONCAT('$[',f.question_number-1,']')))"
	rows, err := tx.QueryContext(ctx, "SELECT "+feedbackFields+","+fields+mistakeFrom+mistakeAssignmentJoin+gradingJoin+commentsJoin+scope+" ORDER BY f.updated_at DESC,s.id DESC,f.question_number LIMIT ? OFFSET ?", append(args, f.Limit, f.Offset)...)
	if err != nil {
		return out, err
	}
	out.Items, err = collectRows(rows, func(row scanner) (domain.Mistake, error) {
		var m domain.Mistake
		err := scanFeedback(row, &m.Feedback, &m.SubmissionID, &m.AssignmentID, &m.Title, &m.Status, &m.Prompt, &m.Answer)
		if m.Status == "returned_once" || m.Status == "returned_again" {
			m.Status = "returned"
		}
		return m, err
	})
	if err != nil {
		return out, err
	}
	return out, tx.Commit()
}

func readMistakeCounts(ctx context.Context, tx *sql.Tx, scope string, args []any) (domain.MistakeCounts, error) {
	var counts domain.MistakeCounts
	rows, err := tx.QueryContext(ctx, "SELECT "+mistakeCategory+" AS category,COUNT(*)"+
		mistakeFrom+mistakeAssignmentJoin+scope+" GROUP BY category", args...)
	if err != nil {
		return counts, err
	}
	defer rows.Close()
	for rows.Next() {
		var category string
		var count int
		if err := rows.Scan(&category, &count); err != nil {
			return counts, err
		}
		counts.All += count
		switch category {
		case "pending":
			counts.Pending = count
		case "submitted":
			counts.Submitted = count
		case "returned_once":
			counts.ReturnedOnce = count
		case "returned_again":
			counts.ReturnedAgain = count
		case "confirmed":
			counts.Confirmed = count
		}
	}
	return counts, rows.Err()
}
