## Context

待办接口已经区分当前身份的三个队列并返回份数。错题本已按服务端状态筛选，旧字段 `pending` 用于全局待订正徽标。

## Goals / Non-Goals

提供角色正确、可翻页复核的题数和状态计数，沿用 React、Go、MySQL，数据仍用现有表与成绩快照。

## Decisions

- `GET /api/mistakes` 新增 `counts`，包含 `all`、`pending`、`submitted`、`returned_once`、`returned_again`、`confirmed`。计入当前用户及班级下匹配 `assignment_id`、`reason` 的所有数据，独立于 `status`、`limit`、`offset`。列表与计数在同一读快照，原 `pending` 保留个人全局语义，等于未筛选的待首次订正、首次退回、再次退回之和。
- `GET /api/assignments/worklist` 每条增加 `question_count`，外层增加 `to_review_question_total`、`to_confirm_question_total`、`to_submit_question_total`。待批阅题数从答卷对应题目总数扣掉已有系统判分的题，包括系统给零分的题。待批复题数重用已提交、尚未确认的订正数，继续返回旧 `correction_count`。未交作业的题数取作业题目总数。
- 份数、题数、列表共用既有授权条件与读快照。无权限与非法筛选延续 401/403/400，计数不放宽本人和本班范围。前端继续使用固定路径，无额外并行请求。加载未确认的数量用短横线，成功返回零时显示 0。
- 错题标签和学生监测分类用同一状态名称和色标，数量用紧凑徽标显示。现有键盘导航保持，数字有辅助阅读提示。工作台行显示「还有 N 题未提交」「N 题待批阅」「N 题待批复」。本迭代界面、读查询和验收的范围以 R1、R2 为准。

## Risks / Trade-offs

计数范围比一页列表大，需按本人和班级过滤后聚合，避免为每条答卷或每个标签额外发请求。未增加写入或迁移。测试规范补充状态全量统计、翻页、跨班和混合批阅的判据。
