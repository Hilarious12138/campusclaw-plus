# 异步处理超时与重复投递复核

| 项目 | 证据 |
|---|---|
| 手段 | Codex 按后端与测试规则读代码，对照 30 秒嵌入延迟与重复投递用例。使用 `make check` 复验。 |
| 对象 | 嵌入 HTTP 客户端 `backend/internal/repository/index.go`、消费者 `backend/internal/repository/rabbit.go` 和验收 A01。 |
| 判据 | 响应头时限与已配置的请求总时限一致。已落库的消息被重投时应确认消费，结果仍只有一份。 |
| 初次发现 | 客户端独立的响应头时限可在 30 秒模拟嵌入完成前结束请求。消费者对已处理的重投仍等待人为配置的 ACK 延迟。 |
| 修复与复验 | `726259b` 对齐两项超时，重复投递跳过测试延迟，并新增客户端超时单测。2026-11-07 的 `717c14c5` 以 Linux arm64 Docker 执行 `make check` 退出 0，A01 两组均通过。 |

MySQL、RabbitMQ 和 Chromium 为真实容器，嵌入延迟由测试替身控制。该记录属于 AI 辅助自审。参见 [后端规范](../.agents/rules/backend.md) 与 [异步性能记录](bench.md)。
