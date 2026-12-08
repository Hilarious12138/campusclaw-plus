package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"reflect"

	"campusclaw-plus/internal/domain"
)

const assignmentFields = "id,title,due_at,questions,published_at"
const submissionFields = "s.id,s.assignment_id,u.username,s.created_at,s.reviewed_at"

type scanner interface{ Scan(...any) error }

func notFound(err error) error {
	if errors.Is(err, sql.ErrNoRows) {
		return domain.ErrNotFound
	}
	return err
}

func scanAssignment(row scanner) (domain.Assignment, error) {
	var a domain.Assignment
	var questions []byte
	err := row.Scan(&a.ID, &a.Title, &a.DueAt, &questions, &a.PublishedAt)
	if err == nil {
		err = json.Unmarshal(questions, &a.Questions)
	}
	return a, notFound(err)
}

func scanSubmission(row scanner) (domain.Submission, error) {
	var s domain.Submission
	err := row.Scan(&s.ID, &s.AssignmentID, &s.Student, &s.CreatedAt, &s.ReviewedAt)
	return s, notFound(err)
}

func collectRows[T any](rows *sql.Rows, scan func(scanner) (T, error)) ([]T, error) {
	defer rows.Close()
	values := []T{}
	for rows.Next() {
		v, err := scan(rows)
		if err != nil {
			return nil, err
		}
		values = append(values, v)
	}
	return values, rows.Err()
}

func assignmentVisibility(u domain.Identity) string {
	if u.Role == "teacher" {
		return ""
	}
	return " AND published_at IS NOT NULL"
}

func scanVisibleAssignment(row scanner, u domain.Identity) (domain.Assignment, error) {
	a, err := scanAssignment(row)
	if u.Role != "teacher" {
		for i := range a.Questions {
			a.Questions[i].ExpectedAnswer = ""
		}
	}
	return a, err
}

func (m *MySQL) Assignments(ctx context.Context, u domain.Identity, page domain.Page) ([]domain.Assignment, error) {
	rows, err := m.db.QueryContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE class_id=?"+assignmentVisibility(u)+" ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?", u.ClassID, page.Limit, page.Offset)
	if err != nil {
		return nil, err
	}
	return collectRows(rows, func(row scanner) (domain.Assignment, error) {
		return scanVisibleAssignment(row, u)
	})
}

func (m *MySQL) Assignment(ctx context.Context, u domain.Identity, id string) (domain.Assignment, error) {
	return scanVisibleAssignment(m.db.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=?"+assignmentVisibility(u), id, u.ClassID), u)
}

func (m *MySQL) assignmentTx(ctx context.Context, fn func(*sql.Tx) error) error {
	tx, err := m.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func recordAssignmentAudit(ctx context.Context, tx *sql.Tx, a domain.Audit, kind, id string) error {
	a.ObjectType, a.ObjectID = kind, id
	return appendAudit(ctx, tx, a)
}

func (m *MySQL) CreateAssignment(ctx context.Context, u domain.Identity, draft domain.AssignmentDraft, a domain.Audit) (domain.Assignment, error) {
	var out domain.Assignment
	questions, err := json.Marshal(draft.Questions)
	if err != nil {
		return out, err
	}
	err = m.assignmentTx(ctx, func(tx *sql.Tx) error {
		result, err := tx.ExecContext(ctx, "INSERT INTO assignments(id,class_id,created_by,title,due_at,questions,created_at,updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE id=id", draft.ID, u.ClassID, u.ID, draft.Title, draft.DueAt, questions)
		if err != nil {
			return err
		}
		out, err = scanAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=? AND created_by=? FOR UPDATE", draft.ID, u.ClassID, u.ID))
		if err != nil {
			return err
		}
		created, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if created == 0 {
			if out.Title != draft.Title || !out.DueAt.Equal(draft.DueAt) || !reflect.DeepEqual(out.Questions, draft.Questions) {
				return domain.ErrConflict
			}
			return nil
		}
		var beforeDeadline bool
		if err := tx.QueryRowContext(ctx, "SELECT due_at>UTC_TIMESTAMP(6) FROM assignments WHERE id=?", draft.ID).Scan(&beforeDeadline); err != nil {
			return err
		}
		if !beforeDeadline {
			return domain.ErrInvalid
		}
		return recordAssignmentAudit(ctx, tx, a, "assignment", out.ID)
	})
	return out, err
}

func (m *MySQL) PublishAssignment(ctx context.Context, u domain.Identity, id string, a domain.Audit) (domain.Assignment, error) {
	var out domain.Assignment
	err := m.assignmentTx(ctx, func(tx *sql.Tx) error {
		var err error
		out, err = scanAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=? FOR UPDATE", id, u.ClassID))
		if err != nil || out.PublishedAt != nil {
			return err
		}
		res, err := tx.ExecContext(ctx, "UPDATE assignments SET published_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6) WHERE id=? AND class_id=? AND due_at>UTC_TIMESTAMP(6)", id, u.ClassID)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return err
		}
		if n != 1 {
			return domain.ErrConflict
		}
		out, err = scanAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=?", id, u.ClassID))
		if err != nil {
			return err
		}
		return recordAssignmentAudit(ctx, tx, a, "assignment", id)
	})
	return out, err
}

func (m *MySQL) Submissions(ctx context.Context, u domain.Identity, id string, page domain.Page) ([]domain.Submission, error) {
	if _, err := m.Assignment(ctx, u, id); err != nil {
		return nil, err
	}
	query := "SELECT " + submissionFields + " FROM assignment_submissions s JOIN users u ON u.id=s.created_by WHERE s.assignment_id=? AND s.class_id=?"
	args := []any{id, u.ClassID}
	if u.Role != "teacher" {
		query += " AND s.created_by=?"
		args = append(args, u.ID)
	}
	rows, err := m.db.QueryContext(ctx, query+" ORDER BY s.created_at DESC,s.id DESC LIMIT ? OFFSET ?", append(args, page.Limit, page.Offset)...)
	if err != nil {
		return nil, err
	}
	return collectRows(rows, scanSubmission)
}

func (m *MySQL) SubmitAssignment(ctx context.Context, u domain.Identity, id string, answers []string, grade domain.AssignmentGrader, a domain.Audit) (domain.Submission, error) {
	var out domain.Submission
	raw, err := json.Marshal(answers)
	if err != nil {
		return out, err
	}
	err = m.assignmentTx(ctx, func(tx *sql.Tx) error {
		// Serialize submissions for one assignment and check the deadline after obtaining the lock.
		ass, err := scanAssignment(tx.QueryRowContext(ctx, "SELECT "+assignmentFields+" FROM assignments WHERE id=? AND class_id=? AND published_at IS NOT NULL FOR UPDATE", id, u.ClassID))
		if err != nil {
			return err
		}
		if len(answers) != len(ass.Questions) {
			return domain.ErrInvalid
		}
		var prior []byte
		err = tx.QueryRowContext(ctx, "SELECT id,answers FROM assignment_submissions WHERE assignment_id=? AND class_id=? AND created_by=? FOR UPDATE", id, u.ClassID, u.ID).Scan(&out.ID, &prior)
		switch {
		case err == nil:
			var saved []string
			if err = json.Unmarshal(prior, &saved); err != nil {
				return err
			}
			if !reflect.DeepEqual(saved, answers) {
				return domain.ErrConflict
			}
			out, err = scanSubmission(tx.QueryRowContext(ctx, "SELECT "+submissionFields+" FROM assignment_submissions s JOIN users u ON u.id=s.created_by WHERE s.id=? AND s.class_id=? AND s.created_by=?", out.ID, u.ClassID, u.ID))
			return err
		case !errors.Is(err, sql.ErrNoRows):
			return err
		}
		sid := NewID()
		res, err := tx.ExecContext(ctx, "INSERT INTO assignment_submissions(id,class_id,assignment_id,created_by,answers,created_at,updated_at) SELECT ?,class_id,id,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM assignments WHERE id=? AND class_id=? AND due_at>UTC_TIMESTAMP(6)", sid, u.ID, raw, id, u.ClassID)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return err
		}
		if n != 1 {
			return domain.ErrConflict
		}
		if err := saveAutomaticMarks(ctx, tx, u, sid, grade(ass.Questions, answers)); err != nil {
			return err
		}
		out, err = scanSubmission(tx.QueryRowContext(ctx, "SELECT "+submissionFields+" FROM assignment_submissions s JOIN users u ON u.id=s.created_by WHERE s.id=? AND s.class_id=? AND s.created_by=?", sid, u.ClassID, u.ID))
		if err != nil {
			return err
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", sid)
	})
	return out, err
}
