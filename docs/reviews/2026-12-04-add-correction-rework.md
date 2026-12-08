# 订正退回与再次提交评审

2026-12-04（Asia/Shanghai）。基线 `0180c5b`，规约先行提交 `37bfd14`，首轮容器受验 `c12222c71e5c0873b53c95a74258cee5b75e8a44`。源码由 Codex 辅助核查，浏览器与数据库结果来自真容器。独立人类评审待补。

| 文件与范围 | 判据和证据 |
|---|---|
| `backend/internal/httpapi/assignments.go`、`backend/internal/service/assignments.go`、`scripts/build-openapi.py` 和生成 OpenAPI | 教师退回带理由和轮次，学生只有本人提交。B01 覆盖 403、404、空理由 400 和过期轮次 409。 |
| `backend/internal/domain/assignments.go`、`backend/internal/repository/assignment_feedback.go` | 业务状态遵循 W01–W03。退回、确认共用同一行锁，B01 并发时一项成功，另一项 409；原答案与成绩未覆盖。 |
| `backend/internal/repository/auth.go`、`correction-rework-schema.sql` | 新增独立表，不编辑旧表定义。历史按轮次查询且带班级条件。第一轮兼容接口和终态可继续读。 |
| `backend/internal/service/correction_hint.go` | 再订正使用最新退回答案和理由，输入截断，保持既有一次对话和 200 输出 tokens 上限。B01 核对替身收到的字段。 |
| `frontend/src/Assignments.tsx`、`Mistakes.tsx`、`AssignmentFeedback.tsx` | B02 真浏览器点击退回、展开历史、第二轮提交和教师确认，320 px 仍无横向溢出。 |
| `apitest/common.py`、`apitest/cases/api/assignments/POST.py`、`apitest/assignment-browser.mjs`、`scripts/grader.mjs` | 接口检查断言失败码和数据库副作用，保留此次竞争结果、回滚结果及真实截图。 |
| Go 图像与检查脚本 | C07 首轮告警 GO-2026-6859。应用、验收、构建和扫描统一更新 Go 1.27.4，1.27.3 不再作为当前工具链。 |

高风险场景以 [并发](../../reports/risk-concurrency.md)、[事务](../../reports/risk-transaction.md)、[权限](../../reports/risk-authz.md) 为准。正常路径从教师退回到学生再次提交再确认，失败路径注入审计写失败并验证归档计数和原有订正均未变。新增历史查询用提交和题号的主键范围，每题最多 10 轮。生产容量与恢复目标不在本阶段验证范围。旧版回滚需暂停作业写入，避免旧接口跨轮修改。

首轮 Docker `sh scripts/integration.sh` 退出 1，21/22，B01、B02 均通过，C07 已从此前的公告不可达变成实际命中 Go 标准库漏洞。12 月 6 日，用 Go 1.27.4 在干净克隆上复验，隔离 Docker 22/22，B01、B02 和 C07 均通过。[复验环境和原始报告校验值](../../reports/gate-red-green.md#干净克隆复验2026-12-06)

同一冻结代码 `596855d` 用 Go 1.27.4 的 `govulncheck -show verbose ./...` 独立复跑，实际扫描标准库与 6 个模块，无漏洞。核查报告见 [门禁证据](../../reports/gate-red-green.md)。本机既有错题从旧版升级后，原有一条记录及其答案和状态保留；新建示例完成两轮，最终只存在一条错题和一条历史。过程没有调用真实模型。查询计划与 Go 单测覆盖率见 [bench.md](../../reports/bench.md)。

## 七类核查

| 类别 | 核查问题 | 手段及结果 |
|---|---|---|
| 接口入口 | 权限、参数校验与 OpenAPI 是否一致？ | 对照 OpenAPI 和 B01。学生退回 403、异班教师 404、空退回意见 400，过期轮次 409。 |
| 业务逻辑 | 教师退回能否保留已交答案，让学生仅提交下一轮？ | 对照 W01–W04，B01 检查提交及历史记录，B02 从教师退回走到学生再交与教师确认。 |
| 数据库操作 | 并发写入和审计失败时能否保持结果一致？ | B01 核对退回与确认只有一项成功。审计失败时保留答案、退回历史零新增。历史查询的样例计划使用主键。 |
| 公共函数 | 超时配置与边界用例是否有回归？ | 复查嵌入客户端超时测试和配置用例，Go 单测记录了四个包的覆盖率。覆盖率阈值尚未加入门禁。 |
| 错误处理 | 拒绝及依赖故障是否返回可判定错误、是否误写库？ | B01 核对 400、403、404、409 和 503。审计失败时同时核对副作用；AI 上游限流和无效响应各请求一次并返回 503。 |
| 安全与隐私 | 登录身份能否限定班级和本人，日志是否暴露密钥？ | B01 验证跨班与同班他人访问 404，R06 对 Go 和 Nginx 日志查请求标识及脱敏。 |
| 性能 | 入队时限、并发重放及历史查询开销是否有依据？ | A01 检查每组 20 次的入队 P95 小于 1 秒，B01 记录同提交并发耗时，MySQL EXPLAIN 检查历史查询。持续吞吐阈值尚未验证。 |

[风险复测](../../reports/risk-transaction.md) · [性能数据与范围](../../reports/bench.md) · [验证入口](../../scripts/check.sh)
