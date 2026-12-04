package domain

import (
	"context"
	"time"
)

type Question struct {
	Prompt string `json:"prompt"`
	Rubric string `json:"rubric"`
}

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
	Assignment Assignment `json:"assignment"`
	Answers    []string   `json:"answers"`
	Feedback   []Feedback `json:"feedback"`
}

type Mark struct {
	Score           int    `json:"score"`
	Comment         string `json:"comment"`
	NeedsCorrection bool   `json:"needs_correction"`
	Reason          string `json:"reason"`
	ChunkID         string `json:"chunk_id"`
}

const MaxCorrectionRounds = 10

type CorrectionReturn struct {
	Round      int       `json:"round"`
	Answer     string    `json:"answer"`
	Reason     string    `json:"reason"`
	ReturnedAt time.Time `json:"returned_at"`
}

type Feedback struct {
	Mark
	Number      int                `json:"number"`
	Round       int                `json:"round"`
	History     []CorrectionReturn `json:"history"`
	Correction  string             `json:"correction"`
	ConfirmedAt *time.Time         `json:"confirmed_at"`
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

type MistakeFilter struct {
	Page
	AssignmentID, Reason, Status string
}

type MistakePage struct {
	Items   []Mistake `json:"items"`
	Pending int       `json:"pending"`
}

type AssignmentStore interface {
	Assignments(context.Context, Identity, Page) ([]Assignment, error)
	Assignment(context.Context, Identity, string) (Assignment, error)
	CreateAssignment(context.Context, Identity, AssignmentDraft, Audit) (Assignment, error)
	PublishAssignment(context.Context, Identity, string, Audit) (Assignment, error)
	Submissions(context.Context, Identity, string, Page) ([]Submission, error)
	Submission(context.Context, Identity, string) (SubmissionDetail, error)
	SubmitAssignment(context.Context, Identity, string, []string, Audit) (Submission, error)
	ReviewSubmission(context.Context, Identity, string, []Mark, Audit) error
	CorrectSubmission(context.Context, Identity, string, int, int, string, Audit) error
	ConfirmCorrection(context.Context, Identity, string, int, int, Audit) error
	ReturnCorrection(context.Context, Identity, string, int, int, string, Audit) error
	Mistakes(context.Context, Identity, MistakeFilter) (MistakePage, error)
}
