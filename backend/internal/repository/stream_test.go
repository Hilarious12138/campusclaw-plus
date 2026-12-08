package repository

import (
	"io"
	"strings"
	"testing"

	"campusclaw-plus/internal/domain"
)

type byteReader struct{ io.Reader }

func (b byteReader) Read(p []byte) (int, error) { return b.Reader.Read(p[:1]) }
func TestModelSSE(t *testing.T) {
	s := ": heart\r\nevent: message\r\ndata: {\"choices\":[{\"delta\":{\"content\":\"中文😀\"}}]}\r\n\r\ndata: {\"choices\":\n" + "data: [{\"delta\":{\"content\":\"[1]\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n"
	var out strings.Builder
	n := 0
	e := parseModelStream(byteReader{strings.NewReader(s)}, func(text string) error { n++; out.WriteString(text); return nil }, nil)
	if e != nil || n != 2 || out.String() != "中文😀[1]" {
		t.Fatal(out.String(), e)
	}
	for _, bad := range []string{"data: broken\n\n", "data: {\"choices\":[{\"delta\":{\"content\":\"partial\"}}]}\n\n", "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n"} {
		if parseModelStream(strings.NewReader(bad), func(string) error { return nil }, nil) == nil {
			t.Fatal("bad stream accepted")
		}
	}
}

func TestDeepSeekHintUsage(t *testing.T) {
	model := ChatModel{BaseURL: "https://api.deepseek.com", Model: "deepseek-flash", MaxTokens: 200}
	body := model.requestPayload(nil)
	thinking, ok := body["thinking"].(map[string]string)
	if body["max_tokens"] != 200 || !ok || thinking["type"] != "disabled" {
		t.Fatal("DeepSeek hint must keep its budget and disable thinking")
	}
	model.BaseURL = "http://fixture:8091/v1"
	if _, ok := model.requestPayload(nil)["thinking"]; ok {
		t.Fatal("provider-specific option leaked to the compatible fixture")
	}
	stream := "data: {\"choices\":[{\"delta\":{\"content\":\"检查括号中的每一项\"},\"finish_reason\":null}]}\n\n" +
		"data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":130,\"completion_tokens\":14,\"total_tokens\":144,\"prompt_cache_hit_tokens\":64,\"prompt_cache_miss_tokens\":66}}\n\n" +
		"data: [DONE]\n\n"
	var count int
	var hint string
	if err := parseModelStream(strings.NewReader(stream), func(part string) error {
		hint += part
		return nil
	}, func(usage domain.ChatUsage) {
		count++
		if usage.Input != 130 || usage.Output != 14 || usage.Total != 144 || usage.CacheHit == nil || *usage.CacheHit != 64 || usage.CacheMiss == nil || *usage.CacheMiss != 66 {
			t.Fatalf("unexpected usage: %+v", usage)
		}
	}); err != nil || count != 1 || hint != "检查括号中的每一项" {
		t.Fatalf("stream result %q, usage events %d, error %v", hint, count, err)
	}
}
