## ADDED Requirements

### Requirement: A1 Publish class assignments

系统 SHALL 允许本班教师创建和发布有截止时间、题干与评分点的文本作业。

#### Scenario: S01 Publish draft

- **GIVEN** 教师已登录且输入包含 1–10 道题及未来截止时间。
- **WHEN** 创建草稿，然后发布。
- **THEN** 草稿对学生不可见，发布后本班学生可见。跨班详情返回 404。学生试图创建或发布返回 403。

### Requirement: A2 Accept one submission per learner

系统 SHALL 保留一个不可覆盖的原始答案版本。

#### Scenario: S02 Replay a submission

- **GIVEN** 本班学生查看已发布且未截止的作业。
- **WHEN** 提交全部题目的文本答案，并发重放同一请求。
- **THEN** 只有一条提交。同内容返回原记录，改变答案返回 409。截止后首次提交返回 409，缺题或空答案返回 400。

### Requirement: A3 Publish teacher feedback atomically

教师 SHALL 逐题反馈并一次发布，错误或审计失败不得留下部分结果。

#### Scenario: S03 Feedback and rollback

- **GIVEN** 本班学生已提交。教师准备好每题的分数及反馈。
- **WHEN** 发布批阅，重试相同内容，并在独立样本注入审计失败。
- **THEN** 正常发布后本人可见，重复不产生第二条反馈，越权无副作用，审计失败返回 503 且整次批阅回滚。

### Requirement: A4 Correct and confirm

系统 SHALL 保留原答案与一版订正，并由教师确认。

#### Scenario: S04 Correction lifecycle

- **GIVEN** 题目被标记为需订正。
- **WHEN** 本人提交订正，随后本班教师确认。
- **THEN** 原文和订正并列可查，状态依次为待订正、已提交订正、已确认。学生确认或跨班读写均被拒绝。

### Requirement: A5 Project personal mistakes

系统 SHALL 根据逐题反馈生成学生个人错题本及待订正数量。

#### Scenario: S05 Filter and review mistakes

- **GIVEN** 同一学生有多题反馈，其中部分需订正。
- **WHEN** 打开错题本，按作业、错因或状态查询。
- **THEN** 仅返回本人需订正的记录，每题一条，显示题干、原答案、错因、订正与状态。授权的讲义切片可打开，非法筛选返回 400。
