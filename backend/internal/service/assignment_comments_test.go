package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"unicode/utf8"

	"campusclaw-plus/internal/domain"
)

type commentReader struct {
	detail domain.SubmissionDetail
	err    error
}

func (r commentReader) Submission(context.Context, domain.Identity, string) (domain.SubmissionDetail, error) {
	return r.detail, r.err
}

type commentStream struct {
	output   string
	messages []domain.ChatMessage
	err      error
}

func (m *commentStream) StreamWithUsage(_ context.Context, messages []domain.ChatMessage, emit func(string) error) (*domain.ChatUsage, error) {
	m.messages = messages
	if m.err != nil {
		return nil, m.err
	}
	return &domain.ChatUsage{Total: 42}, emit(m.output)
}

func commentTestSubmission() domain.SubmissionDetail {
	return domain.SubmissionDetail{
		Submission: domain.Submission{Student: "secret test student"},
		Assignment: domain.Assignment{AssignmentDraft: domain.AssignmentDraft{Questions: []domain.Question{
			{Prompt: "怎样做退位减法？", ExpectedAnswer: "private answer key"},
			{Prompt: "说明验算方法。"},
		}}},
		Answers:        []string{strings.Repeat("甲", 300), "用加法验算"},
		SuggestedMarks: []*domain.Mark{{Score: 0}, nil},
	}
}

func TestAssignmentCommentDraftUsesMinimalData(t *testing.T) {
	model := &commentStream{output: "```json\n[\"检查借位。\", \"  写出加法验算。  \"]\n```"}
	s := AssignmentComments{Submissions: commentReader{detail: commentTestSubmission()}, Model: model}
	draft, err := s.Generate(context.Background(), domain.Identity{Role: "teacher"}, "test-id")
	if err != nil || len(draft.Comments) != 2 || draft.Usage.Total != 42 || draft.Comments[1] != "写出加法验算。" {
		t.Fatalf("unexpected draft: %+v, %v", draft, err)
	}
	if len(model.messages) != 2 || model.messages[1].Role != "user" || !strings.Contains(model.messages[0].Content, AssignmentCommentVersion) {
		t.Fatalf("unexpected request: %+v", model.messages)
	}
	payload := model.messages[1].Content
	for _, private := range []string{"secret test student", "private answer key", "test-id"} {
		if strings.Contains(payload, private) {
			t.Fatal("payload included an unnecessary private field")
		}
	}
	var input struct {
		Questions []commentQuestion
	}
	if err := json.Unmarshal([]byte(payload), &input); err != nil {
		t.Fatal(err)
	}
	if len(input.Questions) != 2 || input.Questions[0].Number != 1 || utf8.RuneCountInString(input.Questions[0].Answer) != 280 ||
		input.Questions[0].Score == nil || *input.Questions[0].Score != 0 || input.Questions[1].Score != nil {
		t.Fatalf("unexpected question payload: %+v", input)
	}
}

func TestAssignmentCommentDraftRejectsUnavailableOrMalformed(t *testing.T) {
	for _, model := range []*commentStream{
		{output: `["缺一题"]`},
		{output: `["合法", null]`},
		{output: `{"comments":["错误格式","第二题"]}`},
		{output: strings.Repeat("字", 6000)},
		{err: errors.New("timeout")},
	} {
		s := AssignmentComments{Submissions: commentReader{detail: commentTestSubmission()}, Model: model}
		draft, err := s.Generate(context.Background(), domain.Identity{Role: "teacher"}, "test-id")
		if !errors.Is(err, errAssignmentCommentUnavailable) || len(draft.Comments) != 0 {
			t.Fatalf("invalid model output returned a draft: %+v, %v", draft, err)
		}
	}
	model := &commentStream{output: `["一","二"]`}
	s := AssignmentComments{Submissions: commentReader{err: domain.ErrNotFound}, Model: model}
	for role, expected := range map[string]error{"student": domain.ErrForbidden, "teacher": domain.ErrNotFound} {
		if _, err := s.Generate(context.Background(), domain.Identity{Role: role}, "test-id"); !errors.Is(err, expected) {
			t.Fatalf("role %s returned %v, want %v", role, err, expected)
		}
	}
	if len(model.messages) != 0 {
		t.Fatal("unauthorized request reached model")
	}
}
