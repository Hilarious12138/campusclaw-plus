package domain

import (
	"context"
	"time"
)

type Question struct {
	Prompt         string `json:"prompt"`
	Rubric         string `json:"rubric"`
	GradingMode    string `json:"grading_mode,omitempty"`
	ExpectedAnswer string `json:"expected_answer,omitempty"`
}

const MathGradingRuleVersion = "math-exact-v1"

type AssignmentGrader func([]Question, []string) []*Mark

type AssignmentDraft struct {
	ID        string     `json:"id"`
	Title     string     `json:"title"`
	DueAt     time.Time  `json:"due_at"`
	Questions []Question `json:"questions"`
}

type Assignment struct {
	AssignmentDraft
	PublishedAt *time.Time `json:"published_at"`
}

type Submission struct {
	ID           string     `json:"id"`
	AssignmentID string     `json:"assignment_id"`
	Student      string     `json:"student"`
	CreatedAt    time.Time  `json:"created_at"`
	ReviewedAt   *time.Time `json:"reviewed_at"`
}

type SubmissionDetail struct {
	Submission
	Assignment      Assignment `json:"assignment"`
	Answers         []string   `json:"answers"`
	Feedback        []Feedback `json:"feedback"`
	SuggestedMarks  []*Mark    `json:"suggested_marks,omitempty"`
	CommentRevision int        `json:"comment_revision"`
}

type Mark struct {
	Score           int    `json:"score"`
	Comment         string `json:"comment"`
	NeedsCorrection bool   `json:"needs_correction"`
	Reason          string `json:"reason"`
	ChunkID         string `json:"chunk_id"`
}

const MaxCorrectionRounds = 10

type CorrectionOutcome string

const (
	CorrectionPendingReview CorrectionOutcome = "pending_review"
	CorrectionPassed        CorrectionOutcome = "passed"
	CorrectionReturned      CorrectionOutcome = "returned"
)

type CorrectionGrader func(Question, string) CorrectionOutcome

type CorrectionReturn struct {
	Round      int       `json:"round"`
	Answer     string    `json:"answer"`
	Reason     string    `json:"reason"`
	ReturnedAt time.Time `json:"returned_at"`
	Source     string    `json:"source,omitempty"`
}

type Feedback struct {
	Mark
	Number           int                `json:"number"`
	Round            int                `json:"round"`
	History          []CorrectionReturn `json:"history"`
	Correction       string             `json:"correction"`
	ConfirmedAt      *time.Time         `json:"confirmed_at"`
	GradingSource    string             `json:"grading_source,omitempty"`
	TeacherComment   string             `json:"teacher_comment,omitempty"`
	CorrectionSource string             `json:"correction_source,omitempty"`
}

type Mistake struct {
	Feedback
	SubmissionID string `json:"submission_id"`
	AssignmentID string `json:"assignment_id"`
	Title        string `json:"title"`
	Prompt       string `json:"prompt"`
	Answer       string `json:"answer"`
	Status       string `json:"status"`
}

type Page struct {
	Limit, Offset int
}

type AssignmentWorkItem struct {
	AssignmentID    string    `json:"assignment_id"`
	Title           string    `json:"title"`
	DueAt           time.Time `json:"due_at"`
	SubmissionID    string    `json:"submission_id,omitempty"`
	Student         string    `json:"student,omitempty"`
	QuestionCount   int       `json:"question_count"`
	CorrectionCount int       `json:"correction_count,omitempty"`
}

type AssignmentWorklist struct {
	ToReview               []AssignmentWorkItem `json:"to_review"`
	ToConfirm              []AssignmentWorkItem `json:"to_confirm"`
	ToSubmit               []AssignmentWorkItem `json:"to_submit"`
	ToReviewTotal          int                  `json:"to_review_total"`
	ToConfirmTotal         int                  `json:"to_confirm_total"`
	ToSubmitTotal          int                  `json:"to_submit_total"`
	ToReviewQuestionTotal  int                  `json:"to_review_question_total"`
	ToConfirmQuestionTotal int                  `json:"to_confirm_question_total"`
	ToSubmitQuestionTotal  int                  `json:"to_submit_question_total"`
}

type MistakeFilter struct {
	Page
	AssignmentID, Reason, Status string
}

type MistakeCounts struct {
	All           int `json:"all"`
	Pending       int `json:"pending"`
	Submitted     int `json:"submitted"`
	ReturnedOnce  int `json:"returned_once"`
	ReturnedAgain int `json:"returned_again"`
	Confirmed     int `json:"confirmed"`
}

type MistakePage struct {
	Items   []Mistake     `json:"items"`
	Pending int           `json:"pending"`
	Counts  MistakeCounts `json:"counts"`
}

type AssignmentStore interface {
	Worklist(context.Context, Identity, Page) (AssignmentWorklist, error)
	Assignments(context.Context, Identity, Page) ([]Assignment, error)
	Assignment(context.Context, Identity, string) (Assignment, error)
	CreateAssignment(context.Context, Identity, AssignmentDraft, Audit) (Assignment, error)
	PublishAssignment(context.Context, Identity, string, Audit) (Assignment, error)
	Submissions(context.Context, Identity, string, Page) ([]Submission, error)
	Submission(context.Context, Identity, string) (SubmissionDetail, error)
	SubmitAssignment(context.Context, Identity, string, []string, AssignmentGrader, Audit) (Submission, error)
	ReviewSubmission(context.Context, Identity, string, []Mark, []string, Audit) error
	PublishAssignmentComments(context.Context, Identity, string, int, []string, Audit) (int, error)
	CorrectSubmission(context.Context, Identity, string, int, int, string, CorrectionGrader, Audit) (CorrectionOutcome, error)
	ConfirmCorrection(context.Context, Identity, string, int, int, Audit) error
	ReturnCorrection(context.Context, Identity, string, int, int, string, Audit) error
	Mistakes(context.Context, Identity, MistakeFilter) (MistakePage, error)
}
