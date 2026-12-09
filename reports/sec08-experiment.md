# AI 学习应用的服务层安全验证

验证时间：2026-11-07（Asia/Shanghai）；受验代码：`717c14c569c67b8e02426a995159de0ee5f5d7c3`。

`make check`退出0，Docker Linux arm64独立环境22/22通过。MySQL、RabbitMQ、Qdrant、MCP及Chromium为真实容器；对话与嵌入为明确标注的测试替身。原始HTML/JSON与截图在本地`reports/acceptance-20261106T163702Z-99671/`，不进入Git。

本次通过项覆盖服务层授权和 MCP 断开后拒绝调用。对话替身为回归用例提供固定响应，结果用于核验工具选择、服务端鉴权与审计。提示词安全实验的输入和判定信号见 [AI 安全用例](../apitest/evals/README.md)。
