## ADDED Requirements

### Requirement: R2 Report attribution and scope

公开报告 SHALL 标明所用开发 Harness，并区分按问题统计的门禁结果与一次完整验收的结果。

#### Scenario: 识别工具与核对红绿证据

- **GIVEN** 开发者已确认报告正文和历史验证记录
- **WHEN** 读者打开根目录报告并查看门禁一节
- **THEN** 在报告开头可识别本次使用的 Harness，并可按来源定位计入的不同问题与对应检查结果
- **AND** 一次完整验收的失败和复跑结果各有受验版本及退出码
