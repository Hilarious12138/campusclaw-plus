package service

import (
	"math/big"
	"regexp"
	"strings"
	"unicode/utf8"

	"campusclaw-plus/internal/domain"
)

const mathExact = "math_exact"

var numericAnswer = regexp.MustCompile(`^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+|[0-9]+\s*/\s*[0-9]+)$`)
var answerVariable = regexp.MustCompile(`^[a-zA-Z]$`)

type mathAnswer struct {
	value    *big.Rat
	variable string
}

func normalizeMathText(input string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case r >= '！' && r <= '～':
			return r - 0xfee0
		case r == '−':
			return '-'
		case r == '\u3000':
			return ' '
		default:
			return r
		}
	}, strings.TrimSpace(input))
}

func parseMathAnswer(input string) (mathAnswer, bool) {
	input = normalizeMathText(input)
	if utf8.RuneCountInString(input) > 64 {
		return mathAnswer{}, false
	}
	var variable string
	if left, right, hasVariable := strings.Cut(input, "="); hasVariable {
		variable = strings.TrimSpace(left)
		if !answerVariable.MatchString(variable) {
			return mathAnswer{}, false
		}
		input = strings.TrimSpace(right)
	}
	if !numericAnswer.MatchString(input) {
		return mathAnswer{}, false
	}
	if strings.Contains(input, ".") {
		value, ok := new(big.Rat).SetString(input)
		return mathAnswer{value: value, variable: variable}, ok
	}
	numerator, denominator, fraction := strings.Cut(input, "/")
	if !fraction {
		denominator = "1"
	}
	n, _ := new(big.Int).SetString(strings.TrimSpace(numerator), 10)
	d, _ := new(big.Int).SetString(strings.TrimSpace(denominator), 10)
	if d.Sign() == 0 {
		return mathAnswer{}, false
	}
	return mathAnswer{value: new(big.Rat).SetFrac(n, d), variable: variable}, true
}

func gradeMath(questions []domain.Question, answers []string) []*domain.Mark {
	marks := make([]*domain.Mark, len(questions))
	for i, question := range questions {
		switch gradeCorrection(question, answers[i]) {
		case domain.CorrectionPassed:
			marks[i] = &domain.Mark{Score: 100, Comment: "答案正确。"}
		case domain.CorrectionReturned:
			marks[i] = &domain.Mark{
				Comment:         "请检查计算步骤、符号或分数是否已化简。",
				NeedsCorrection: true,
				Reason:          "计算结果与标准答案不同",
			}
		}
	}
	return marks
}

func gradeCorrection(question domain.Question, text string) domain.CorrectionOutcome {
	if question.GradingMode != mathExact {
		return domain.CorrectionPendingReview
	}
	expected, expectedOK := parseMathAnswer(question.ExpectedAnswer)
	answer, answerOK := parseMathAnswer(text)
	if !expectedOK || !answerOK || (answer.variable != "" && answer.variable != expected.variable) {
		return domain.CorrectionPendingReview
	}
	if answer.value.Cmp(expected.value) == 0 {
		return domain.CorrectionPassed
	}
	return domain.CorrectionReturned
}
