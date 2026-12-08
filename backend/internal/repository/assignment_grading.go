package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"campusclaw-plus/internal/domain"
)

func findAutomaticMarks(ctx context.Context, tx *sql.Tx, u domain.Identity, id string) ([]*domain.Mark, error) {
	var raw []byte
	err := tx.QueryRowContext(ctx, "SELECT automatic_marks FROM assignment_grading_results WHERE submission_id=? AND class_id=?", id, u.ClassID).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var marks []*domain.Mark
	err = json.Unmarshal(raw, &marks)
	return marks, err
}

func saveAutomaticMarks(ctx context.Context, tx *sql.Tx, u domain.Identity, id string, marks []*domain.Mark) error {
	matched := 0
	for _, mark := range marks {
		if mark != nil {
			matched++
		}
	}
	if matched == 0 {
		return nil
	}
	raw, err := json.Marshal(marks)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO assignment_grading_results(submission_id,class_id,rule_version,automatic_marks) VALUES(?,?,?,?)", id, u.ClassID, domain.MathGradingRuleVersion, raw)
	if err != nil || matched < len(marks) {
		return err
	}
	published := make([]domain.Mark, len(marks))
	for i, mark := range marks {
		published[i] = *mark
	}
	return publishAssignmentFeedback(ctx, tx, u, id, published, "")
}
