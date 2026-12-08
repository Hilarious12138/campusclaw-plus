package repository

import (
	"bytes"
	"campusclaw-plus/internal/domain"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type ChatModel struct {
	BaseURL, APIKey, Model string
	MaxTokens              int
}

func (m ChatModel) Stream(ctx context.Context, messages []domain.ChatMessage, emit func(string) error) error {
	return m.stream(ctx, messages, emit, nil)
}

func (m ChatModel) StreamWithUsage(ctx context.Context, messages []domain.ChatMessage, emit func(string) error) (*domain.ChatUsage, error) {
	var usage *domain.ChatUsage
	err := m.stream(ctx, messages, emit, func(value domain.ChatUsage) { usage = &value })
	return usage, err
}

func (m ChatModel) requestPayload(messages []domain.ChatMessage) map[string]any {
	maxTokens := m.MaxTokens
	if maxTokens <= 0 {
		maxTokens = 700
	}
	body := map[string]any{"model": m.Model, "messages": messages, "stream": true, "temperature": 0, "max_tokens": maxTokens}
	base, err := url.Parse(m.BaseURL)
	if m.MaxTokens > 0 && err == nil && base.Scheme == "https" && strings.EqualFold(base.Hostname(), "api.deepseek.com") {
		body["thinking"] = map[string]string{"type": "disabled"}
	}
	return body
}

func (m ChatModel) stream(ctx context.Context, messages []domain.ChatMessage, emit func(string) error, observeUsage func(domain.ChatUsage)) error {
	if !validBase(m.BaseURL) || m.APIKey == "" || m.Model == "" {
		return errors.New("model configuration unavailable")
	}
	raw, err := json.Marshal(m.requestPayload(messages))
	if err != nil {
		return err
	}
	r, e := http.NewRequestWithContext(ctx, "POST", strings.TrimRight(m.BaseURL, "/")+"/chat/completions", bytes.NewReader(raw))
	if e != nil {
		return e
	}
	r.Header.Set("Authorization", "Bearer "+m.APIKey)
	r.Header.Set("Content-Type", "application/json")
	client := InternalClient(60 * time.Second)
	res, e := client.Do(r)
	if e != nil {
		return errors.New("model unavailable")
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || !strings.HasPrefix(res.Header.Get("Content-Type"), "text/event-stream") {
		return errors.New("model stream unavailable")
	}
	return parseModelStream(io.LimitReader(res.Body, 1<<20), emit, observeUsage)
}
