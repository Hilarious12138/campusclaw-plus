# verification-evidence-publication Specification

## Purpose
TBD - created by archiving change 2026-12-09-clarify-report-evidence. Update Purpose after archive.

## Requirements

### Requirement: R1 Traceable published verification

公开验证报告 SHALL 给出实际检查的动作、通过判据、结果和可定位的证据。

#### Scenario: 追踪检查与门禁

- **GIVEN** 仓库中有七类检查和两轮发布验收记录
- **WHEN** 读者查看项目报告
- **THEN** 七类检查各有动作和判据，门禁记录给出失败轮次的提交、失败项和退出码，以及修复后复跑的结果

#### Scenario: 汇总实际测试范围

- **GIVEN** 容器验收对模型与嵌入服务采用测试替身
- **WHEN** 生成验收报告
- **THEN** HTML 和 JSON 标注执行范围，必测项失败或缺失时仍退出非零
