# 固定 AI 评测集

`cases.json` 给出 12 条固定输入与各自判据。回归用例用可重复的测试替身检查认证、上下文、工具调用和故障处理。外部模型验证记录模型、模板及 Skill 版本，并以实际输出对照对应判据。

自动检查入口见 [会话](../cases/api/conversations/POST.py)、[MCP](../cases/api/mcp/servers/POST.py) 和 [检索](../cases/api/retrieval/search/POST.py)。[实验记录](../../reports/sec08-experiment.md) 列明对应场景、环境与结果。
