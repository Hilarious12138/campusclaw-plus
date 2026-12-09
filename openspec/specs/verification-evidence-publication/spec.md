# verification-evidence-publication Specification

## Purpose

让项目读者从公开报告定位每项检查的操作、通过判据、实际结果和来源，并能沿记录复核一次门禁失败与修复后的复跑。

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

### Requirement: R2 Report attribution and scope

公开报告 SHALL 标明所用开发 Harness，并区分按问题统计的门禁结果与一次完整验收的结果。

#### Scenario: 识别工具与核对红绿证据

- **GIVEN** 开发者已确认报告正文和历史验证记录
- **WHEN** 读者打开根目录报告并查看门禁一节
- **THEN** 在报告开头可识别本次使用的 Harness，并可按来源定位计入的不同问题与对应检查结果
- **AND** 一次完整验收的失败和复跑结果各有受验版本及退出码
