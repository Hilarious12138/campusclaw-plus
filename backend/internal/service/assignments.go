package service

import (
	"context"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"campusclaw-plus/internal/domain"
)

var assignmentID = regexp.MustCompile(`^[0-9a-f]{32}$`)
var assignmentChunkID = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

type Assignments struct{ Store domain.AssignmentStore }

func validAssignmentText(s string, min, max int) bool {
	n := utf8.RuneCountInString(s)
	return utf8.ValidString(s) && n >= min && n <= max
}

func (s Assignments) Create(ctx context.Context, u domain.Identity, d domain.AssignmentDraft, a domain.Audit) (domain.Assignment, error) {
	if u.Role != "teacher" {
		return domain.Assignment{}, domain.ErrForbidden
	}
	d.Title = strings.TrimSpace(d.Title)
	d.DueAt = d.DueAt.UTC().Truncate(time.Microsecond)
	if !assignmentID.MatchString(d.ID) || !validAssignmentText(d.Title, 1, 100) || d.DueAt.IsZero() || d.DueAt.Year() < 1000 || d.DueAt.Year() > 9999 || len(d.Questions) < 1 || len(d.Questions) > 10 {
		return domain.Assignment{}, domain.ErrInvalid
	}
	for i := range d.Questions {
		q := &d.Questions[i]
		q.Prompt, q.Rubric = strings.TrimSpace(q.Prompt), strings.TrimSpace(q.Rubric)
		if !validAssignmentText(q.Prompt, 1, 2000) || !validAssignmentText(q.Rubric, 1, 1000) {
			return domain.Assignment{}, domain.ErrInvalid
		}
	}
	return s.Store.CreateAssignment(ctx, u, d, a)
}

func (s Assignments) Publish(ctx context.Context, u domain.Identity, id string, a domain.Audit) (domain.Assignment, error) {
	if u.Role != "teacher" {
		return domain.Assignment{}, domain.ErrForbidden
	}
	return s.Store.PublishAssignment(ctx, u, id, a)
}

func (s Assignments) Submit(ctx context.Context, u domain.Identity, id string, answers []string, a domain.Audit) (domain.Submission, error) {
	if u.Role != "student" {
		return domain.Submission{}, domain.ErrForbidden
	}
	if len(answers) < 1 || len(answers) > 10 {
		return domain.Submission{}, domain.ErrInvalid
	}
	for i := range answers {
		answers[i] = strings.TrimSpace(answers[i])
		if !validAssignmentText(answers[i], 1, 4000) {
			return domain.Submission{}, domain.ErrInvalid
		}
	}
	return s.Store.SubmitAssignment(ctx, u, id, answers, a)
}

func (s Assignments) Review(ctx context.Context, u domain.Identity, id string, marks []domain.Mark, a domain.Audit) error {
	if u.Role != "teacher" {
		return domain.ErrForbidden
	}
	if len(marks) < 1 || len(marks) > 10 {
		return domain.ErrInvalid
	}
	for i := range marks {
		m := &marks[i]
		m.Comment, m.Reason = strings.TrimSpace(m.Comment), strings.TrimSpace(m.Reason)
		if m.Score < 0 || m.Score > 100 || !validAssignmentText(m.Comment, 1, 2000) ||
			!validAssignmentText(m.Reason, 0, 200) || (m.NeedsCorrection && m.Reason == "") ||
			(m.ChunkID != "" && !assignmentChunkID.MatchString(m.ChunkID)) {
			return domain.ErrInvalid
		}
	}
	return s.Store.ReviewSubmission(ctx, u, id, marks, a)
}

func (s Assignments) Correct(ctx context.Context, u domain.Identity, id string, number, round int, answer string, a domain.Audit) error {
	if u.Role != "student" {
		return domain.ErrForbidden
	}
	answer = strings.TrimSpace(answer)
	if !validCorrectionRound(number, round) || !validAssignmentText(answer, 1, 4000) {
		return domain.ErrInvalid
	}
	return s.Store.CorrectSubmission(ctx, u, id, number, round, answer, a)
}

func (s Assignments) Confirm(ctx context.Context, u domain.Identity, id string, number, round int, a domain.Audit) error {
	if u.Role != "teacher" {
		return domain.ErrForbidden
	}
	if !validCorrectionRound(number, round) {
		return domain.ErrInvalid
	}
	return s.Store.ConfirmCorrection(ctx, u, id, number, round, a)
}

func (s Assignments) Return(ctx context.Context, u domain.Identity, id string, number, round int, reason string, a domain.Audit) error {
	if u.Role != "teacher" {
		return domain.ErrForbidden
	}
	reason = strings.TrimSpace(reason)
	if !validCorrectionRound(number, round) || !validAssignmentText(reason, 1, 300) {
		return domain.ErrInvalid
	}
	return s.Store.ReturnCorrection(ctx, u, id, number, round, reason, a)
}

func validCorrectionRound(number, round int) bool {
	return number >= 1 && number <= 10 && round >= 1 && round <= domain.MaxCorrectionRounds
}
