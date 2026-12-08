package service

import "testing"

func TestCorrectionHintTopic(t *testing.T) {
	for question, expected := range map[string]string{
		"１＋３＝？":                "一位数加法",
		"计算 36 + 18，只填得数。":     "进位加法",
		"计算 74 − 38，只填得数。":     "退位减法",
		"计算 2−7":               "负数加减",
		"化成小数":                 "分数与小数互化",
		"解 x + 4 = 2，填写 x 的值。": "一步方程",
		"请写出一道加法算式说明怎样验算。":     "加法验算",
		"课堂纪律情况":               "",
	} {
		if actual := correctionHintTopic(question); actual != expected {
			t.Errorf("%q => %q, want %q", question, actual, expected)
		}
	}
}
