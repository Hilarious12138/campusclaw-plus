# 门禁红绿验证

验证时间：2026-11-07（Asia/Shanghai）；受验代码：`717c14c569c67b8e02426a995159de0ee5f5d7c3`。

`make check`退出0，Docker Linux arm64独立环境22/22通过。MySQL、RabbitMQ、Qdrant、MCP及Chromium为真实容器；对话与嵌入为明确标注的测试替身。真实AI、评分、独立人类评审、异机复验未完成。原始HTML/JSON与截图在本地`reports/acceptance-20261106T163702Z-99671/`，不进入Git。

## 安全扫描门禁红绿证明

提交：717c14c569c67b8e02426a995159de0ee5f5d7c3

隔离人工标识fixture，不是真实凭证，也不加入Git历史。相同扫描器，相同期望：命中必须拒绝，删除后扫描通过。此记录只证明秘密扫描子门禁，完整依赖/安全门禁见当日基线。

红退出码：1
```json
{"check": "secret-scan", "findings": 1, "status": "failed"}
```
绿退出码：0
```json
{"check": "secret-scan", "findings": 0, "status": "passed"}
```

真实依赖红绿与人工扫描fixture是两类证据，不混用；真实依赖日志哈希见docs/verification/security-fix-history.json。

## 作业浏览器子检查（2026-12-04）

同一个 `sh scripts/integration.sh` 与 B02 场景，`9ac9e74` 在普通 HTTP 保存草稿失败，`bf56689` 通过并生成作业截图。细节在 [review-01.md](review-01.md)。本轮 Go 公告源不可达仍使全套本地门禁非零，GitHub 的本轮 CI 红绿尚待补录。

## Go 标准库（2026-12-04）

首轮基线 `c12222c71e5c0873b53c95a74258cee5b75e8a44` 运行 `sh scripts/integration.sh`。21 项通过，C07 非零。公告源已应答，扫描明确报告 Go 1.27.3 命中 [GO-2026-6859](https://pkg.go.dev/vuln/GO-2026-6859)。该次原始 JSON SHA-256 为 `6368daf71334f24ac496ebeb8d8458476fd0c36c47128547ee13111f9fb95d04`。

处置提交 `596855d` 统一更新到 Go 1.27.4，并固定官方镜像摘要。判据仍是相同的 C07 可达性扫描无漏洞，不把公告源网络故障算成通过。

在 `596855d` 冻结源码上，用同一 govulncheck 版本、官方公告源与 Go 1.27.4 运行 `govulncheck -show verbose ./...`，实测无漏洞。随后 `make check` 的安全检查阶段也通过 Go 和 npm 审计。完整 Docker 汇总单独记录。

## 干净克隆复验（2026-12-06）

北京时间 21:22，`c1a2ecba13de84957108a60f278f18d320f16f6f` 干净克隆，Linux arm64 Docker。`sh scripts/integration.sh` 退出 0，22 项通过、0 项失败、0 项阻塞。C07 使用 Go 1.27.4 与同版 govulncheck 通过，B01、B02 和 A01 均通过。原始报告 `acceptance-20261206T131858Z-48909/report.json` 的 SHA-256 为 `399618367ea15c7311d12796e077ea4e95a3a5c496ef8cc9e99546d515a9c6e3`。

验收镜像的 Alpine 包下载缓慢。本次在本机用 Compose 覆盖文件复用已安装的 Chromium 156、Node 与验收工具，复制仓库固定摘要的 Go 1.27.4，并从干净克隆重新复制源码、校验前端锁文件。业务服务、用例、扫描规则、判据和编排脚本沿用仓库版本。MySQL、RabbitMQ、Qdrant 和 Chromium 真实运行，模型和嵌入使用测试替身。

北京时间 21:29，在相同克隆与覆盖配置下执行 `make check`，退出 0，Docker 汇总再次通过 22 项。原始机器报告 `acceptance-20261206T132534Z-55130/report.json` 的 SHA-256 为 `ef0c4025379ba33b15e9b1cf7dac8ab03bd9c00f89a5b40b2fa99eae8a89933f`。另一次使用标准 Dockerfile 的 `make check` 已通过静态、单测、构建和独立 Go/npm 扫描，其验收镜像安装 Alpine 包时长时间停滞，手动结束后 `make` 退出 2，22 个验收用例均未执行。标准构建需在网络正常的环境复验。

## 公开主干状态（2026-12-06）

公开主干为 `b03d3c6`，保护规则要求 PR 及 `check`、`grade` 两项。该提交最近一轮定时检查两项均未通过。[主干保护规则](https://github.com/Hilarious12138/campusclaw-plus/rules/26003569) · [定时检查](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/46391211051)

## PR #12 标准 Linux 验收（2026-12-06）

北京时间 21:38，PR 来源提交 `6c57e21`，GitHub 的干净合并快照为 `dd2c1e49f4d6a21f19a2d3e3f1984b06f0289ba9`。`grade` 在 Linux x64 上使用仓库的标准 Dockerfile 和 `sh scripts/grade.sh`，实测 22 项通过、0 项失败、0 项阻塞。机器报告 SHA-256 为 `2396bcdaeb8f43ea83b389ea6d8f8ef12a483c114e1e1c9b32ca716df4575245`。[标准验收任务](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/47655681756/job/146101416667) · [当前 PR 检查](https://github.com/Hilarious12138/campusclaw-plus/pull/12/checks)
