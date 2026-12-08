# 订正提示的调用和权限复核

受验提交 `2564d8e09e72acb11741dcb62cd2b4b9010eb38b`，2026-12-04（Asia/Shanghai）。

| 项目 | 核查 |
|---|---|
| 手段 | `sh scripts/integration.sh`，B01 走真实 Go/MySQL，读取明确标注的对话替身计数和参数。B02 用 Chromium 点击错题本按钮并生成截图。 |
| 对象 | `backend/internal/service/correction_hint.go`、提交详情授权、提示按钮、一条讲义出处。 |
| 判据 | 有依据且授权时恰好一次对话请求，输出上限 200 tokens，嵌入零调用。拒绝或无依据时零对话请求。上游限流和无效返回各请求一次，接口 503。 |
| 实际 | B01/B02 均通过，`reports/acceptance-*/api/assignment-evidence.json` 的 `hint` 节记录实际计数。独立试用令 `AI_ENABLED=false`、`EMBEDDING_*` 全空，仍能解析讲义并给出替身提示。 |

AI 辅助源码复核确认，模型收到的 JSON 只有题干、答案、错因、讲义摘录四项，无客户端指定班级、评分写接口或工具。真实模型质量和独立人类评审待补。
