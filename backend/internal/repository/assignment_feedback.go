package repository

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"

	"campusclaw-plus/internal/domain"
)

const feedbackFields = "f.question_number,f.score,f.comment,f.needs_correction,f.reason,f.chunk_id,COALESCE(f.correction,''),f.confirmed_at"

func feedbackTargets(f *domain.Feedback) []any {
	return []any{&f.Number, &f.Score, &f.Comment, &f.NeedsCorrection, &f.Reason, &f.ChunkID, &f.Correction, &f.ConfirmedAt}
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
	err = tx.QueryRowContext(ctx, "SELECT "+submissionFields+",s.answers FROM assignment_submissions s JOIN users u ON u.id=s.created_by"+where, args...).Scan(&detail.ID, &detail.AssignmentID, &detail.Student, &detail.CreatedAt, &detail.ReviewedAt, &raw)
	if err != nil {
		return detail, notFound(err)
	}
	if err = json.Unmarshal(raw, &detail.Answers); err != nil {
		return detail, err
	}
	detail.Assignment, err = scanAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=?", detail.AssignmentID, u.ClassID))
	if err != nil {
		return detail, err
	}
	rows, err := tx.QueryContext(ctx, "SELECT "+feedbackFields+" FROM assignment_feedback f WHERE f.submission_id=? AND f.class_id=? ORDER BY f.question_number", id, u.ClassID)
	if err != nil {
		return detail, err
	}
	detail.Feedback, err = collectRows(rows, func(row scanner) (domain.Feedback, error) {
		var f domain.Feedback
		err := row.Scan(feedbackTargets(&f)...)
		return f, err
	})
	if err != nil {
		return detail, err
	}
	return detail, tx.Commit()
}

func (m *MySQL) ReviewSubmission(ctx context.Context, u domain.Identity, id string, marks []domain.Mark, a domain.Audit) error {
	raw, err := json.Marshal(marks)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(raw)
	hash := hex.EncodeToString(sum[:])
	where, args := submissionScope(u, id)
	return m.assignmentTx(ctx, func(tx *sql.Tx) error {
		var prior string
		var count int
		err := tx.QueryRowContext(ctx, "SELECT s.review_hash,JSON_LENGTH(s.answers) FROM assignment_submissions s"+where+" FOR UPDATE", args...).Scan(&prior, &count)
		if err != nil {
			return notFound(err)
		}
		if prior != "" {
			if prior != hash {
				return domain.ErrConflict
			}
			return nil
		}
		if count != len(marks) {
			return domain.ErrInvalid
		}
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
		if _, err := tx.ExecContext(ctx, "UPDATE assignment_submissions SET review_hash=?,reviewed_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6) WHERE id=? AND class_id=?", hash, id, u.ClassID); err != nil {
			return err
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", id)
	})
}

func (m *MySQL) CorrectSubmission(ctx context.Context, u domain.Identity, id string, number int, answer string, a domain.Audit) error {
	return m.changeCorrection(ctx, u, id, number, answer, false, a)
}

func (m *MySQL) ConfirmCorrection(ctx context.Context, u domain.Identity, id string, number int, a domain.Audit) error {
	return m.changeCorrection(ctx, u, id, number, "", true, a)
}

func (m *MySQL) changeCorrection(ctx context.Context, u domain.Identity, id string, number int, answer string, confirm bool, a domain.Audit) error {
	where, args := submissionScope(u, id)
	return m.assignmentTx(ctx, func(tx *sql.Tx) error {
		var owner string
		err := tx.QueryRowContext(ctx, "SELECT s.created_by FROM assignment_submissions s"+where+" FOR UPDATE", args...).Scan(&owner)
		if err != nil {
			return notFound(err)
		}
		var correction sql.NullString
		var confirmed, needed bool
		err = tx.QueryRowContext(ctx, "SELECT correction,confirmed_at IS NOT NULL,needs_correction FROM assignment_feedback WHERE submission_id=? AND question_number=? AND class_id=? FOR UPDATE", id, number, u.ClassID).Scan(&correction, &confirmed, &needed)
		if err != nil {
			return notFound(err)
		}
		if !needed {
			return domain.ErrConflict
		}
		if confirm {
			if confirmed {
				return nil
			}
			if !correction.Valid {
				return domain.ErrConflict
			}
			_, err = tx.ExecContext(ctx, "UPDATE assignment_feedback SET confirmed_at=UTC_TIMESTAMP(6),confirmed_by=?,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", u.ID, id, number, u.ClassID)
		} else {
			if correction.Valid {
				if correction.String == answer {
					return nil
				}
				return domain.ErrConflict
			}
			_, err = tx.ExecContext(ctx, "UPDATE assignment_feedback SET correction=?,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", answer, id, number, u.ClassID)
		}
		if err != nil {
			return err
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", id)
	})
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
	const from = " FROM assignment_submissions s JOIN assignment_feedback f ON f.submission_id=s.id AND f.class_id=s.class_id"
	scope := " WHERE s.class_id=? AND s.created_by=? AND f.needs_correction=true"
	args := []any{u.ClassID, u.ID}
	if err = tx.QueryRowContext(ctx, "SELECT COUNT(*)"+from+scope+" AND f.correction IS NULL", args...).Scan(&out.Pending); err != nil {
		return out, err
	}
	const status = "CASE WHEN f.confirmed_at IS NOT NULL THEN 'confirmed' WHEN f.correction IS NOT NULL THEN 'submitted' ELSE 'pending' END"
	if f.Status != "" {
		scope += " AND (" + status + ")=?"
		args = append(args, f.Status)
	}
	if f.AssignmentID != "" {
		scope += " AND s.assignment_id=?"
		args = append(args, f.AssignmentID)
	}
	if f.Reason != "" {
		scope += " AND LOCATE(?,f.reason)>0"
		args = append(args, f.Reason)
	}
	fields := "s.id,s.assignment_id,a.title," + status + ",JSON_UNQUOTE(JSON_EXTRACT(a.questions,CONCAT('$[',f.question_number-1,'].prompt'))),JSON_UNQUOTE(JSON_EXTRACT(s.answers,CONCAT('$[',f.question_number-1,']')))"
	scopeWithAssignment := " JOIN assignments a ON a.id=s.assignment_id AND a.class_id=s.class_id"
	rows, err := tx.QueryContext(ctx, "SELECT "+feedbackFields+","+fields+from+scopeWithAssignment+scope+" ORDER BY f.updated_at DESC,s.id DESC,f.question_number LIMIT ? OFFSET ?", append(args, f.Limit, f.Offset)...)
	if err != nil {
		return out, err
	}
	out.Items, err = collectRows(rows, func(row scanner) (domain.Mistake, error) {
		var m domain.Mistake
		targets := append(feedbackTargets(&m.Feedback), &m.SubmissionID, &m.AssignmentID, &m.Title, &m.Status, &m.Prompt, &m.Answer)
		err := row.Scan(targets...)
		return m, err
	})
	if err != nil {
		return out, err
	}
	return out, tx.Commit()
}
