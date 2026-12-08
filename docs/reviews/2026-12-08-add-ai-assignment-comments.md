# 教师整卷评语审核记录

2026-12-08，Asia/Shanghai。仓库基线 `7936506`，受审范围为本地工作树中 [整卷评语变更](../../openspec/changes/2026-12-08-add-ai-assignment-comments/specs/ai-assignment-comments/spec.md) 的 API、模型、MySQL、React 和验收用例。既有数学评分和订正保留原业务规则。审查由维护执行端完成，独立人类评审未执行。

## 七类核查

| 对象 | 检查与证据 |
| --- | --- |
| 接口入口 | 生成请求没有客户端题目输入，服务根据本班教师与答卷 ID 读取。单独发布要求评语和当前版本，原批阅入口可选带逐题评语。Swagger 覆盖新增操作。 |
| 业务逻辑 | 评语草稿只供教师本页编辑。已批阅卷可单独发布，混合卷可与原人工评分一并发布。学生只读取发布文本。 |
| 数据库操作 | 每份答卷只有一行发布评语，独立存放文本、修订号、创建者与更新时间。发布、反馈和审计在同一事务，沿用提交行锁与现有班级条件。 |
| 公共函数 | 复用现有流式 ChatModel、用量元数据、审计接口、评分写入与错题本。可用既有对话模型环境运行。 |
| 错误处理 | 生成限时 25 秒，一次调用，无自动重试。错误数量、缺字段、异常 JSON、依赖不可用时无草稿入库。表单保留已有文本。 |
| 安全与隐私 | 模型请求只带每题题序、截断的题干及作答和可用分数。学生身份、标准答案、令牌、完整资料和工具清单省略。AI 数据和日志、发布响应分别核查。 |
| 性能 | 每卷最多 10 题，每次出站最多 1000 输出 token，题干和答案各限 280 字，发布文本每题最多 300 字。MySQL 依据答卷主键关联。正式容量压测未执行。 |

## 七维结论与高风险

| 维度 | 结论或判据 |
| --- | --- |
| 需求覆盖 | R1 生成与可见性、R2 显式发布与保留分数均纳入验收。 |
| 规约一致性 | 两类发布入口共用逐题文本校验。数学及教师评分仍由原规则决定。 |
| 失败路径 | 权限、非法文本、模型限流、异常 JSON、旧版本和审计失败用例各检查副作用。 |
| 查询性能 | 学生查询仅按已经授权的答卷联合评语表，无外部调用。 |
| 重复代码 | 原来和新增的模型调用复用截断与用量提取，学生反馈和错题本共用评语读取。 |
| 漏洞风险 | 对照匿名、学生、跨班和不存在场景核对拒绝。浏览器按文本显示教师评语。 |
| 并发、事务和一致性 | 相同文本重试返回当前版本，旧修订更改返回 409。审计写入失败回滚新评语，混合卷同时回滚成绩和评语。 |

## 逐文件审查

| 文件 | 检查结果 |
| --- | --- |
| `backend/internal/httpapi/assignments.go`、`platform.go`、`backend/cmd/api/main.go` | 读取路由、发布路由区分清楚。模型启用状态只在教师登录后提供给界面。生成审计携带模型与提示词版本，用量缺失时为 unknown。 |
| `backend/internal/domain/assignments.go`、`ai.go`、`backend/internal/service/assignment_comments.go`、`assignments.go`、`correction_hint.go` | 检查请求脱敏、有界读取、JSON 校验和错误口径。新增单测验证角色拒绝、无出站、超长截断、输入字段和模型异常。 |
| `backend/internal/repository/assignment_comments.go`、`assignment_feedback.go`、`auth.go`、`assignment-comments-schema.sql` | 审查唯一行、修订冲突、无重写分数、回滚及旧批阅幂等兼容。旧库部署成功，新增迁移在独立空库复验。 |
| `frontend/src/AssignmentCommentEditor.tsx`、`AssignmentFeedback.tsx`、`Assignments.tsx`、`Mistakes.tsx`、`Workspace.tsx` | 教师可生成并修改逐题文本，页内草稿在失败时保留。学生视图只显示已发布的教师评语。 |
| `scripts/build-openapi.py`、`frontend/public/openapi.json`、`apitest/assignment_comment_cases.py`、`apitest/assignment-browser.mjs`、`apitest/fixtures/server.mjs` | Swagger 对照实际接口。B01 核对数据库、权限和模型替身，B02 验证编辑、失败保留和发布后的师生差异。 |

## 实际验证

- OpenSpec 严格校验及 Go 测试通过。独立空库 `make acceptance` 退出码 0，九条 HTTP 检查、MySQL 恢复、优雅停机和 Chrome 基础页面通过。
- 使用真实 DeepSeek 对两道数学题生成两条评语。学生发布前未见草稿。初稿有一条较详细的计算提示，教师改写为下一步检查建议后发布。学生作业和错题本读取已发布文本，原分数 0、100 与订正状态保持。实验使用独立数据库和自拟试卷。
- 本机教学环境已经部署。Chrome 用教师账号打开已有已批阅答卷，核对「生成本卷评语」按钮，保存不含凭据的本地截图。
- Docker B01 验证草稿私有、严格按题序、授权拒绝、一次调用、评语发布后分数与订正状态、重放、修订冲突与事务回滚。B02 验证待批阅和已出分的两种页面，模拟 503 后可以继续编辑和发布。两项使用模型替身，证据位于本地报告目录。
- `make check` 退出码 0，Docker 自动验收 22/22 通过。本地验收目录为 `reports/acceptance-20261208T110933Z-95767/`。浏览器证据分别为 `assignment-comment-draft.png` 和 `assignment-comment-published.png`。

本轮本机部署及验收通过。独立人类评审、异机复验与合入待进行，变更目录保留开放状态。
