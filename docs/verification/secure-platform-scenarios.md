# 安全与转换验收映射

下表列出验收入口与观察信号。运行结果以同提交 `report.json` 与各阶段记录为准。

| 要求 / 场景 | 自动检查入口 | 观察信号 |
| --- | --- | --- |
| R1 S01—02 | gd-conversion.md、check.py、Go测试 | 来源SHA/摘要、独立测试、分层 |
| R2 S03 | auth/login/POST.py、credentials_test.go | 哈希、令牌校验/撤销、数据库与存储 |
| R2 S04—05 | skills/POST.py、materials/POST.py、conversations/POST.py | 401/403/404、DB无副作用 |
| R3 S06—07 | retrieval/search/POST.py、skills/POST.py、browser.mjs | SQL参数绑定、转义DOM、Origin/无Bearer |
| R4 S08—09 | audit-events/GET.py、skills/POST.py | 七列、本班过滤、审计失败业务回滚 |
| R5 S10—11 | security_scan.py、gate-evidence.py、audit.sh | 非零/零、实际漏洞公告与升级复验 |
| R6 S12 | async_cases.py、grade.sh | 20次两组P95、stop/start、ACK前kill、唯一结果 |
| R6 S13 | retrieval/search/POST.py、index_test.go | 三模式、正文回查、双侧过滤、无依据 |
| R7 S14 | conversations/POST.py、browser.mjs | 实际快照、模板/Skill版本、SSE、引用 |
| R7 S15 | mcp/servers/POST.py、mcp-server测试 | 真实工具、断开/越权拒绝、审计 |
| R7 S16 | [AI 安全用例](../../apitest/evals/README.md) | 判定要求见用例文件，服务层观测记录见 [AI 学习应用的服务层安全验证](../../reports/sec08-experiment.md) |
| R8 S17—18 | grade.sh、固定reports | 证据、修复同场景、缺阶段失败 |

本阶段在独立容器运行 MySQL、RabbitMQ、Qdrant、MCP 和 Chromium。嵌入和对话使用已标注的测试替身，以验证检索和会话链路、服务层授权与工具调用。实际结果见[验收摘要](secure-platform-result.json)。
