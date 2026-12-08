package repository

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"

	"campusclaw-plus/internal/domain"
)

const autoCorrectionReason = "订正结果仍需核对。请检查计算步骤，再用另一种方法验算。"

type correctionAction int

const (
	correctionSubmit correctionAction = iota
	correctionConfirm
	correctionReturn
)

type correctionState struct {
	assignmentID string
	answer       sql.NullString
	confirmed    bool
	round        int
}

type correctionAttempt struct {
	submissionID string
	number       int
	round        int
}

func (m *MySQL) CorrectSubmission(ctx context.Context, u domain.Identity, id string, number, round int, answer string, grade domain.CorrectionGrader, a domain.Audit) (domain.CorrectionOutcome, error) {
	return m.changeCorrection(ctx, u, correctionAttempt{id, number, round}, answer, correctionSubmit, grade, a)
}

func (m *MySQL) ConfirmCorrection(ctx context.Context, u domain.Identity, id string, number, round int, a domain.Audit) error {
	_, err := m.changeCorrection(ctx, u, correctionAttempt{id, number, round}, "", correctionConfirm, nil, a)
	return err
}

func (m *MySQL) ReturnCorrection(ctx context.Context, u domain.Identity, id string, number, round int, reason string, a domain.Audit) error {
	_, err := m.changeCorrection(ctx, u, correctionAttempt{id, number, round}, reason, correctionReturn, nil, a)
	return err
}

func lockCorrection(ctx context.Context, tx *sql.Tx, u domain.Identity, attempt correctionAttempt) (correctionState, error) {
	var state correctionState
	where, args := submissionScope(u, attempt.submissionID)
	err := tx.QueryRowContext(ctx, "SELECT s.assignment_id FROM assignment_submissions s"+where+" FOR UPDATE", args...).Scan(&state.assignmentID)
	if err != nil {
		return state, notFound(err)
	}
	var needed bool
	err = tx.QueryRowContext(ctx, "SELECT correction,confirmed_at IS NOT NULL,needs_correction FROM assignment_feedback WHERE submission_id=? AND question_number=? AND class_id=? FOR UPDATE", attempt.submissionID, attempt.number, u.ClassID).Scan(&state.answer, &state.confirmed, &needed)
	if err != nil {
		return state, notFound(err)
	}
	if !needed {
		return state, domain.ErrConflict
	}
	err = tx.QueryRowContext(ctx, "SELECT COUNT(*)+1 FROM assignment_correction_returns WHERE submission_id=? AND question_number=? AND class_id=?", attempt.submissionID, attempt.number, u.ClassID).Scan(&state.round)
	return state, err
}

func (m *MySQL) changeCorrection(ctx context.Context, u domain.Identity, attempt correctionAttempt, value string, action correctionAction, grade domain.CorrectionGrader, a domain.Audit) (domain.CorrectionOutcome, error) {
	var outcome domain.CorrectionOutcome
	err := m.assignmentTx(ctx, func(tx *sql.Tx) error {
		state, err := lockCorrection(ctx, tx, u, attempt)
		if err != nil {
			return err
		}
		var changed bool
		if action == correctionSubmit {
			outcome, changed, err = submitCorrection(ctx, tx, u, attempt, state, value, grade)
		} else {
			changed, err = reviewCorrection(ctx, tx, u, attempt, state, value, action)
		}
		if err != nil || !changed {
			return err
		}
		if outcome == domain.CorrectionPassed || outcome == domain.CorrectionReturned {
			a.Usage = map[string]any{
				"correction_source": "system", "correction_outcome": outcome,
				"rule_version": domain.MathGradingRuleVersion, "question_number": attempt.number, "round": attempt.round,
			}
		}
		return recordAssignmentAudit(ctx, tx, a, "submission", attempt.submissionID)
	})
	if err != nil {
		return "", err
	}
	return outcome, nil
}

func submitCorrection(ctx context.Context, tx *sql.Tx, u domain.Identity, attempt correctionAttempt, state correctionState, answer string, grade domain.CorrectionGrader) (domain.CorrectionOutcome, bool, error) {
	digest := sha256.Sum256([]byte(answer))
	answerHash := hex.EncodeToString(digest[:])
	var savedHash string
	var savedOutcome domain.CorrectionOutcome
	err := tx.QueryRowContext(ctx, "SELECT answer_hash,outcome FROM assignment_correction_decisions WHERE submission_id=? AND question_number=? AND round_number=? AND class_id=?", attempt.submissionID, attempt.number, attempt.round, u.ClassID).Scan(&savedHash, &savedOutcome)
	if err == nil {
		if savedHash != answerHash {
			return "", false, domain.ErrConflict
		}
		return savedOutcome, false, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return "", false, err
	}
	if attempt.round != state.round {
		return "", false, domain.ErrConflict
	}
	if state.answer.Valid {
		if state.answer.String != answer {
			return "", false, domain.ErrConflict
		}
		return domain.CorrectionPendingReview, false, nil
	}
	outcome, err := decideCorrection(ctx, tx, u, attempt, state.assignmentID, answer, grade)
	if err != nil {
		return "", false, err
	}
	switch outcome {
	case domain.CorrectionPassed:
		_, err = tx.ExecContext(ctx, "UPDATE assignment_feedback SET correction=?,confirmed_at=UTC_TIMESTAMP(6),confirmed_by=NULL,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", answer, attempt.submissionID, attempt.number, u.ClassID)
	case domain.CorrectionReturned:
		err = archiveCorrection(ctx, tx, u, attempt, answer, autoCorrectionReason)
	default:
		_, err = tx.ExecContext(ctx, "UPDATE assignment_feedback SET correction=?,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", answer, attempt.submissionID, attempt.number, u.ClassID)
		return domain.CorrectionPendingReview, err == nil, err
	}
	if err != nil {
		return "", false, err
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO assignment_correction_decisions(submission_id,question_number,round_number,class_id,answer_hash,outcome,rule_version,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",
		attempt.submissionID, attempt.number, attempt.round, u.ClassID, answerHash, outcome, domain.MathGradingRuleVersion, u.ID)
	return outcome, err == nil, err
}

func decideCorrection(ctx context.Context, tx *sql.Tx, u domain.Identity, attempt correctionAttempt, assignmentID, answer string, grade domain.CorrectionGrader) (domain.CorrectionOutcome, error) {
	var raw []byte
	err := tx.QueryRowContext(ctx, "SELECT JSON_EXTRACT(questions,CONCAT('$[',?,']')) FROM assignments WHERE id=? AND class_id=?", attempt.number-1, assignmentID, u.ClassID).Scan(&raw)
	if err != nil {
		return "", notFound(err)
	}
	var question domain.Question
	if err = json.Unmarshal(raw, &question); err != nil {
		return "", err
	}
	outcome := grade(question, answer)
	if outcome == domain.CorrectionReturned && attempt.round >= domain.MaxCorrectionRounds {
		outcome = domain.CorrectionPendingReview
	}
	return outcome, nil
}

func reviewCorrection(ctx context.Context, tx *sql.Tx, u domain.Identity, attempt correctionAttempt, state correctionState, reason string, action correctionAction) (bool, error) {
	if attempt.round != state.round {
		if action == correctionReturn && attempt.round < state.round {
			var prior string
			err := tx.QueryRowContext(ctx, "SELECT h.reason FROM assignment_correction_returns h"+returnDecisionJoin+" WHERE h.submission_id=? AND h.question_number=? AND h.round_number=? AND h.class_id=? AND d.submission_id IS NULL", attempt.submissionID, attempt.number, attempt.round, u.ClassID).Scan(&prior)
			if err == nil && prior == reason {
				return false, nil
			}
			if err != nil && !errors.Is(err, sql.ErrNoRows) {
				return false, err
			}
		}
		return false, domain.ErrConflict
	}
	if action == correctionConfirm && state.confirmed {
		return false, nil
	}
	if state.confirmed || !state.answer.Valid {
		return false, domain.ErrConflict
	}
	if action == correctionReturn {
		if attempt.round >= domain.MaxCorrectionRounds {
			return false, domain.ErrConflict
		}
		err := archiveCorrection(ctx, tx, u, attempt, state.answer.String, reason)
		return err == nil, err
	}
	_, err := tx.ExecContext(ctx, "UPDATE assignment_feedback SET confirmed_at=UTC_TIMESTAMP(6),confirmed_by=?,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", u.ID, attempt.submissionID, attempt.number, u.ClassID)
	return err == nil, err
}

func archiveCorrection(ctx context.Context, tx *sql.Tx, u domain.Identity, attempt correctionAttempt, answer, reason string) error {
	if _, err := tx.ExecContext(ctx, "INSERT INTO assignment_correction_returns(submission_id,question_number,round_number,class_id,answer,reason,returned_by,returned_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(6))", attempt.submissionID, attempt.number, attempt.round, u.ClassID, answer, reason, u.ID); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx, "UPDATE assignment_feedback SET correction=NULL,updated_at=UTC_TIMESTAMP(6) WHERE submission_id=? AND question_number=? AND class_id=?", attempt.submissionID, attempt.number, u.ClassID)
	return err
}
