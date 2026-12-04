# 订正提示评审与验证

2026-12-04（Asia/Shanghai），规划 `6ef3414`，受验代码 `2564d8e09e72acb11741dcb62cd2b4b9010eb38b`。使用 Codex 辅助源码复核，实际行为以容器测试与本机 Chrome 为准。独立人类评审待补。

| 对象 | 核查问题、办法和结果 |
|---|---|
| 接口 | 复核 `httpapi/assignments.go` 和 `platform.go` 的新路由与按题号校验。B01 验证 401、403、404、409 和请求体拒绝。新增响应沿用请求标识与原错误格式。 |
| 业务 | 复核 `service/correction_hint.go`。资格判断在读资料和对话前完成。B01 对比返回引用和实际发送的摘录，无资料零调用。 |
| 数据库 | 复用本人提交详情和班级切片查询。未新增迁移或写分逻辑。审计记录操作、模型、版本和耗时，源码核对生成结果不写业务数据。 |
| 公共函数 | 复用模型流读取及既有限时 HTTP 客户端。配置测试覆盖仅对话可用、缺 API key、旧 AI 模式保持。 |
| 错误 | B01 注入 429 和无效事件，收到 503 且每次尝试只打一次上游。不存在部分提示成功。 |
| 安全 | 请求上下文由服务端按本人范围选取。截断学生文本与讲义，React 按纯文本展示。真实供应商的提示词抵抗能力待测。 |
| 性能 | B01 确认对话一次、嵌入零次、最多 200 输出 tokens。无需加载对话历史。真实服务耗时和收费未测。 |
| 界面与配置 | `CorrectionHint.tsx`、`Mistakes.tsx`、`Workspace.tsx`、Compose 与生成的 OpenAPI 对齐。B02 录下提示、测试替身标记与讲义片段。 |

规约 S01–S04 分别对应 B01 参数和返回、B01 负例、B01 无资料/故障，以及 Config 单测加本机独立开关实测。正常路径从本人待订正题读取授权讲义，再调用一次模型。拒绝路径在模型适配器之前结束，实测越权和无资料的调用数为零。脚本计数与具体判据见 [review-04.md](../../reports/review-04.md)。

- `openspec validate --all --strict` 通过 11 项。独立 Docker `sh scripts/integration.sh` 通过 21/22，唯一未通过的 C07 为 Go 漏洞公告下载 EOF。报告保留失败状态。另行执行 `make check`，静态、构建、OpenSpec 和 npm 审计已通过，Go 扫描工具下载因 `proxy.golang.org` EOF 失败，make 退出 2。
- `reports/acceptance-*/correction-hint.png` 是实际 Docker Chromium 截图，`api/assignment-evidence.json` 是同一次运行的参数和计数摘要。
- 本机试用的 AI 问答开关为 false，启用独立提示开关，三个对话参数指向明确标注的本地替身。没有真实模型流量，未消耗供应商额度。合并前还需补全 Go 审计与 GitHub CI，真实 API 联调单独验收。

## 官方 DeepSeek 单次联调

2026-12-04 21:55（北京时间），受验代码 `957f87ce737fa48919e46e45a6d211fd743bb1a2`。在本机 Chromium 登录示例学生，用一条合成方程错题点击一次。收到 200/OK，浏览器请求耗时 659 ms，界面显示真实提示和《分配律讲义.md》的切片。请求标识 `2244e03eadba7445db7698b9487f50b4`。

| 核对项 | 实际结果 |
|---|---|
| 调用范围 | `deepseek-flash`，非思考模式，最多 200 输出 tokens。未启用向量或常规 AI 问答。 |
| 供应商用量 | 输入 123，其中缓存未命中 123，输出 16，总计 139 tokens。审计只记录计数、请求标识、模型、版本和耗时。 |
| 费用 | 根据当日空闲时段每百万未命中输入 1 元、输出 4 元推算，约 0.000187 元。峰时同请求约 0.000374 元。[DeepSeek 官方价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) |
| 接口兼容 | Go 用例复验最终 SSE 块中的文本和用量，并断言普通兼容地址不接收 DeepSeek 专有参数。[DeepSeek 对话 API](https://api-docs.deepseek.com/zh-cn/api/create-chat-completion/) |

S05 已验证。该样本说明真实服务能完成一次受限提示，完整模型评测、独立评审和 GitHub CI 另行记录。本机配置和真实截图保留在仓库外。
