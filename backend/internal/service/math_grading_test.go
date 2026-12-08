package service

import (
	"strings"
	"testing"

	"campusclaw-plus/internal/domain"
)

func TestMathGrading(t *testing.T) {
	cases := []struct {
		name, standard, answer string
		score                  int
	}{
		{"equivalent fractions", "0.5", "２ ／ ４", 100},
		{"leading zero in base ten", "10", "010", 100},
		{"decimal", "1/10", ".100", 100},
		{"signed fraction", "-0.5", "−02 / 04", 100},
		{"same variable", "x=3", "ｘ ＝ ３", 100},
		{"variable omitted", "x=3", "3", 100},
		{"correct format but incorrect", "x=3", "x=4", 0},
		{"no tolerance", "1/3", "0.3333", 0},
		{"different variable", "x=3", "y=3", -1},
		{"non-numeric explanation", "3", "因为 5-2=3", -1},
		{"unit", "3", "3 cm", -1},
		{"invalid division", "2", "1/0", -1},
		{"too long", "2", strings.Repeat("7", 65), -1},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			question := domain.Question{GradingMode: mathExact, ExpectedAnswer: tt.standard}
			mark := gradeMath([]domain.Question{question}, []string{tt.answer})[0]
			if tt.score < 0 {
				if mark != nil {
					t.Fatalf("expected teacher review, got %+v", mark)
				}
				return
			}
			if mark == nil || mark.Score != tt.score || mark.NeedsCorrection != (tt.score == 0) || mark.Comment == "" {
				t.Fatalf("unexpected mark: %+v", mark)
			}
		})
	}
}

func TestMathExpectedAnswerSyntax(t *testing.T) {
	for _, input := range []string{"1/0", "1+2", "x=y=2", "xy=2", "NaN", "1e3", strings.Repeat("2", 65)} {
		if _, ok := parseMathAnswer(input); ok {
			t.Errorf("accepted invalid standard answer %q", input)
		}
	}
}
