# CampusClaw Plus 项目报告

[GitHub 仓库](https://github.com/Hilarious12138/campusclaw-plus) · 演示视频下载地址待录制上传后补充

个人项目。维护者负责产品范围确认、技术选型决策和提交审核，Codex 辅助实现与验证。实现分层见 `backend/internal/` 和 `frontend/src/`，变更记录在 `openspec/changes/`，证据在 `reports/`。

## 1. 一句话介绍

CampusClaw Plus 帮助班级教师发布和批阅作业，让学生沿着错因、讲义和每轮订正记录完成改错。

## 2. AI 参与的产出

Codex 作为 Harness，按 `AGENTS.md` 和 `.agents/rules/` 执行。AI 辅助生成代码、OpenSpec 规约、接口用例 `apitest/cases/`、浏览器回归 `apitest/assignment-browser.mjs`、评审记录 `docs/reviews/`、检查脚本 `scripts/check.sh` 和部署说明 `docs/deployment.md`。

七类核查问题、方法和结果见 `docs/reviews/2026-11-06-add-secure-platform-capabilities.md` 和 `docs/reviews/2026-12-04-add-correction-rework.md`。

## 3. 审核记录

- `reports/review-01.md` 记录脚本发现的普通 HTTP 草稿保存失败和修复复验。
- `reports/review-02.md` 记录 AI 对 30 秒 HTTP 头超时与重投等待的复核。
- `reports/review-03.md` 记录自动验收与扫描红绿证据。
- `reports/review-04.md` 记录对话次数、上下文和无依据时的断言。

## 4. 高风险三查

以 `sh scripts/integration.sh` 复跑数据库和 API 测试。 `reports/risk-concurrency.md` 核对 20 个重放请求只创建一份提交，`reports/risk-transaction.md` 核对审计写失败不产生部分反馈，`reports/risk-authz.md` 核对同班非本人和跨班资源访问均不可读。退回与确认的竞态也已复验，同轮只能生效一项；审计故障既不清空已提交答案，也不新增历史。样例索引和覆盖率基线在 `reports/bench.md`。

## 5. 门禁与演示

验证入口是 `make check`，Docker 独立运行用 `sh scripts/integration.sh`。Go 1.27.3 在实际扫描中被拦截，更新到 1.27.4 后，同规则扫描无漏洞。红绿证据见 `reports/gate-red-green.md`。真实 DeepSeek 订正提示的单次调用、讲义出处和费用见 `docs/reviews/2026-12-04-add-correction-hint.md`。正式提交前固定同一验收提交并补入 CI 与视频证据。

演示顺序为运行验证命令、展示教师发布与批阅、学生提交并获得有讲义出处的提示、教师退回、学生再次订正并查看历史。

## 6. 复盘

一次有记录的返工发生在普通 HTTP 浏览器测试。API 正常，但页面草稿保存使用了仅在安全上下文可用的接口，直接阻断整条录制主线。修复后在相同容器地址重放成功，新增了普通 HTTP 场景，保留失败与成功的记录。详见 `reports/review-01.md`。
