# 作业与错题本评审

2026-12-04（Asia/Shanghai）。基线 `b03d3c6`，规划 `a32207b`，受验代码 `bf56689b0f1827c8c57185ce5ad2397e14c2f64a`。维护者确认人工批阅、订正和错题本的交付范围。源码复核由 AI 辅助，接口、数据库及浏览器结果来自脚本。独立人类评审待补。

按[变更规约](../../openspec/changes/2026-12-04-add-assignment-feedback/specs/assignment-feedback/spec.md)审查。端到端流程同时涉及 5 个场景和跨表事务，约 1,100 行手写产品代码按下表分组核查。生成的 OpenAPI JSON 单列。

| 核查对象 | 方法、判据与结论 |
|---|---|
| 接口入口 | 路由与 OpenAPI 对照，检查字段、分页、Bearer、业务码。B01 保证草稿可见性、非法输入 400、匿名 401、学生写 403 和跨班 404。 |
| 业务逻辑 | 对照 S01–S05 追踪草稿 → 发布 → 提交 → 批阅 → 订正 → 确认。精确重放保留原结果，变更已提交答案返回 409。B01 与 B02 通过。 |
| 数据库 | 查询带班级和所有者，唯一键保护提交与逐题结果。篡改引用范围和审计写失败分别验证无半写。旧库启动迁移保留四个原账号。生产备份恢复待演练。 |
| 公共函数 | 复用请求、JSON 校验、审计、事务和课程片段鉴权；新路径验空值、题数、截止边界和缺分数。全库覆盖率门槛待量化。 |
| 错误处理 | 关注重复点击、截止、跨班、外键引用与故障回滚。浏览器首轮在普通 HTTP 无法生成安全上下文专用 UUID，后续修复并重跑成功。 |
| 安全和隐私 | B01 用同班另一学生与 B 班账号检查详情无数据，并检查未获授权讲义不会写入。秘密扫描和 npm 审计通过。此次 Go 公告源连接失败，保留未验证。 |
| 性能 | B01 真实 MySQL 并发同一提交 20 次，P95 8.60ms，保存 1 行。列表限制 20/100 并有稳定排序。执行计划专项检查及多学生、多班吞吐待测。 |

## 按文件复核

| 文件 | 结论 |
|---|---|
| `backend/cmd/api/main.go`、`backend/internal/httpapi/platform.go`、`backend/internal/httpapi/assignments.go` | 可用。复用现有身份和错误外壳，修改操作在事务内审计，B01 验证入口与拒绝。 |
| `backend/internal/domain/assignments.go`、`backend/internal/service/assignments.go` | 可用。数据字段、边界和角色逐项对应规约。 |
| `backend/internal/repository/assignments.go` | 可用。核对锁内截止判断、提交唯一键、重复请求不改写。 |
| `backend/internal/repository/assignment_feedback.go` | 可用。审核、订正、确认在各自事务内执行，错题读取从本人提交下取逐题反馈。 |
| `backend/internal/repository/assignment-schema.sql`、`backend/internal/repository/auth.go` | 可用。新增迁移文件，未修改旧 SQL，升级验证见复验记录。 |
| `frontend/src/Assignments.tsx`、`frontend/src/AssignmentFeedback.tsx` | 可用。教师和学生操作由真实浏览器覆盖，普通 HTTP 生成草稿 ID 的缺陷已修复。 |
| `frontend/src/Mistakes.tsx`、`frontend/src/Workspace.tsx`、`frontend/src/styles.css` | 可用。错题状态和原答案对照可见，真实 Chromium 320px 无横向溢出。 |
| `scripts/build-openapi.py`、`frontend/public/openapi.json`、`apitest/cases/openapi.json/GET.py` | 可用。新接口进公开文档，匿名逐路径复查。 |
| `apitest/cases/api/assignments/POST.py`、`apitest/assignment-browser.mjs`、`apitest/browser.mjs`、`scripts/grader.mjs` | 可用。新增真实数据库断言与 UI 主链路，报告含截图及实际采样。 |

需求覆盖以 S01–S05 及 [复验记录](../verification/assignment-feedback.md) 为准。需求一致性已核对，批阅结果由教师发布。失败条件及副作用见三查文件。查询性能限定为本次样本。复用现有请求和审计函数，未量化重复率。已列出漏洞审计未完成项。并发、事务、权限分别对应 [并发](../../reports/risk-concurrency.md)、[事务](../../reports/risk-transaction.md)、[权限](../../reports/risk-authz.md)。

本工作分支供本地演示和后续复验。恢复 Go 漏洞公告访问后重跑同一提交的 `make check` 和 Docker 验收，再处理归档、CI 和独立评审。
