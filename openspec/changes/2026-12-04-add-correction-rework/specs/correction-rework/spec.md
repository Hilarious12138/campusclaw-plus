## ADDED Requirements

### Requirement: W1 Return a submitted correction

教师 SHALL 能退回本班当前轮次已提交的订正，并留下理由。

#### Scenario: W01 Return and resubmit

- **GIVEN** 学生提交了第一轮订正。
- **WHEN** 本班教师退回，学生查看错题本并提交第二轮。
- **THEN** 错题本原项状态变为需重新订正，显示第一轮答案和理由；第二轮提交后，教师可确认，原答案、原成绩与历次答案可查。

#### Scenario: W02 Deny stale or unauthorized rework

- **GIVEN** 第一轮已退回，或请求者无本班教师权限。
- **WHEN** 重发第一轮确认、用不同意见覆盖原退回、或尝试跨班退回。
- **THEN** 依次返回 409、409、404。学生操作教师退回为 403。完全相同的退回重放不重复建行，合法旧首轮客户端仍可提交。

#### Scenario: W03 Roll back failed return

- **GIVEN** 当前轮次已经提交，审计失败。
- **WHEN** 教师尝试退回。
- **THEN** 返回 503，当前答案和状态保持，历史无半写。并发退回与确认只生效一项。

#### Scenario: W04 Show prior feedback

- **GIVEN** 错题等待再次订正，历史已有教师退回理由。
- **WHEN** 打开作业或错题本并请求按需提示。
- **THEN** 展示原答案、历史和当前状态。提示只发送最近退回答案与意见及授权片段，真实模型不参与自动测试。
