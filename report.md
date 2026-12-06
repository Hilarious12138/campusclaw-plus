# CampusClaw Plus 项目报告

[GitHub 仓库](https://github.com/Hilarious12138/campusclaw-plus) · **演示视频下载地址待录制上传后补充。** 本报告包含本地交付分支的作业与订正功能，公开主干仍为 `b03d3c6`。

个人项目。维护者负责确定功能范围、开发决策和验收。Codex 辅助实现、自审和测试。

## 1. 一句话介绍

CampusClaw Plus 帮助班级教师布置和批阅作业，让学生依据错因、班级讲义与每轮反馈完成订正，并在错题本回看过程。

## 2. AI 参与的产出

除代码与 OpenSpec 规约外，Codex 还辅助编写了工程规则（开发和完成判据）、API 和浏览器测试（跨班拒绝、作业和错题流程）、检查编排（一键生成 Docker 验收报告）、评审记录（缺陷和复验）及部署说明（安装、启动与故障定位）。[Harness 入口](AGENTS.md) · [规则](.agents/rules/) · [测试](apitest/) · [验收编排](scripts/grade.sh) · [评审](docs/reviews/) · [部署](docs/deployment.md)

接口、业务逻辑、数据库、公共函数、错误处理、安全与性能均逐项核查。现有自动门禁覆盖异步入队的 P95，单测覆盖率与持续吞吐尚未设置合入阈值。[七类核查表](docs/reviews/2026-12-04-add-correction-rework.md#七类核查) · [测量记录](reports/bench.md)

## 3. 审核记录

- 浏览器脚本发现普通 HTTP 下草稿保存失败。换用兼容的随机数 API 后，同场景通过。[评审 01](reports/review-01.md)
- AI 自审发现嵌入请求的响应头超时短于配置的总时限，以及重复投递仍等待测试用 ACK 延迟。修复后通过 30 秒任务及重投用例。[评审 02](reports/review-02.md)
- 脚本验证缺少验收阶段、清理失败或命中测试凭据时均返回非零。[评审 03](reports/review-03.md)
- 脚本验证有授权讲义时订正提示只请求模型一次，越权或无依据时为零。另用合成样例实际调用 DeepSeek 一次，返回带讲义出处的提示。[评审 04](reports/review-04.md) · [真实模型调用记录](docs/reviews/2026-12-04-add-correction-hint.md)

## 4. 高风险三查

| 检查 | 可观察判据与实测结果 |
|---|---|
| 并发 | 20 次重放只产生 1 条提交。对同一轮同时确认和退回，仅一项成功，另一项返回 409。[并发记录](reports/risk-concurrency.md) |
| 事务 | 让隔离数据库的审计写入失败，接口返回 503，原答案保留、退回历史零新增。[事务记录](reports/risk-transaction.md) |
| 权限 | 学生调用教师退回接口返回 403，异班教师访问返回 404，资源数据未返回。[权限记录](reports/risk-authz.md) |

三项均由下节的 `make check` 纳入 Docker B01 用例。

## 5. 门禁与演示

准备 Git、Docker Compose、Make、Python 3 和 OpenSpec 1.13.0 后，在干净克隆中运行 `make check`。它执行格式、规约、测试、依赖扫描和隔离 Docker 验收，结果保存在 `reports/acceptance-*/`。GitHub `main` 要求通过 PR 合并，并且 `check` 与 `grade` 均通过。[部署与验证](docs/deployment.md) · [主干规则](https://github.com/Hilarious12138/campusclaw-plus/rules/26003569) · [工作流](.github/workflows/check.yml)

Go 1.27.3 的可达漏洞扫描曾使验收失败。升级到 1.27.4 后，`c1a2ecb` 通过同一规则。本地干净克隆复用缓存验收工具，`make check` 退出 0，22 项通过。标准构建因 Alpine 包下载停滞而中止，本版本 GitHub CI 待跑。[红绿证据](reports/gate-red-green.md)

演示先展示 `make check` 的真实结果，再走教师发布和批阅、学生提交和获取带讲义依据的订正提示、教师退回、学生再提交和查看历史。自动验收使用模型和嵌入替身。当前范围已做真实浏览器回归，独立人类评审和异机复验待补。

## 6. 复盘

影响演示最大的一次返工是学生完整作业流程卡在教师第一次保存草稿。API 原本可用，但页面使用了要求安全上下文的随机 ID 接口，在普通 HTTP 的容器地址下保存失败。一次失败等待了 30 秒，还需从头重跑发布、批阅和订正。改用兼容的随机数接口后，将普通 HTTP 场景固化为浏览器用例。[复盘证据](reports/review-01.md)
