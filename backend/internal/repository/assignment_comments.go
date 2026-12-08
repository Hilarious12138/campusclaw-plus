package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"

	"campusclaw-plus/internal/domain"
)

func (m *MySQL) PublishAssignmentComments(ctx context.Context, u domain.Identity, id string, revision int, comments []string, a domain.Audit) (int, error) {
	if u.Role != "teacher" {
		return 0, domain.ErrForbidden
	}
	var next int
	err := m.assignmentTx(ctx, func(tx *sql.Tx) error {
		var reviewed bool
		var count int
		err := tx.QueryRowContext(ctx, "SELECT reviewed_at IS NOT NULL,JSON_LENGTH(answers) FROM assignment_submissions WHERE id=? AND class_id=? FOR UPDATE", id, u.ClassID).Scan(&reviewed, &count)
		if err != nil {
			return notFound(err)
		}
		if count != len(comments) {
			return domain.ErrInvalid
		}
		if !reviewed {
			return domain.ErrConflict
		}
		var previous []string
		var current int
		var raw []byte
		err = tx.QueryRowContext(ctx, "SELECT revision,comments FROM assignment_published_comments WHERE submission_id=? AND class_id=? FOR UPDATE", id, u.ClassID).Scan(&current, &raw)
		switch {
		case err == nil:
			if err := json.Unmarshal(raw, &previous); err != nil {
				return err
			}
			if revision <= current && slices.Equal(comments, previous) {
				next = current
				return nil
			}
		case !errors.Is(err, sql.ErrNoRows):
			return err
		}
		if revision != current {
			return domain.ErrConflict
		}
		next = current + 1
		if err := saveAssignmentComments(ctx, tx, u, id, next, comments); err != nil {
			return err
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", id)
	})
	if err != nil {
		return 0, err
	}
	return next, nil
}

func saveAssignmentComments(ctx context.Context, tx *sql.Tx, u domain.Identity, id string, revision int, comments []string) error {
	raw, err := json.Marshal(comments)
	if err != nil {
		return err
	}
	if revision == 1 {
		_, err = tx.ExecContext(ctx, "INSERT INTO assignment_published_comments(submission_id,class_id,comments,revision,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))", id, u.ClassID, raw, revision, u.ID, u.ID)
	} else {
		_, err = tx.ExecContext(ctx, "UPDATE assignment_published_comments SET comments=?,revision=?,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND class_id=?", raw, revision, u.ID, id, u.ClassID)
	}
	return err
}
