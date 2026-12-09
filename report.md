# CampusClaw Plus 项目报告

本项目使用 **Codex** 作为 AI 开发环境（Harness）。

[项目仓库](https://github.com/Hilarious12138/campusclaw-plus) · [交付版本 81e56e1](https://github.com/Hilarious12138/campusclaw-plus/tree/81e56e1) · [交付 PR #12](https://github.com/Hilarious12138/campusclaw-plus/pull/12)

## 1. 一句话介绍

CampusClaw Plus 是一套面向开展班级数学练习的教师和学生的教学平台，提供本班讲义检索、作业发布、客观数学题自动批改和多轮错题订正，解决教师需要逐份查找待批答卷和待确认订正、学生收到反馈后难以定位错因和讲义依据的问题。

## 2. AI 写了什么

开发者使用 Harness 辅助编写业务代码、OpenSpec 规约和以下七类交付材料。

- **工程规则**约定开发流程和八类规范。[工程规则入口](https://github.com/Hilarious12138/campusclaw-plus/blob/main/AGENTS.md)
- **测试用例**覆盖重复交卷、越权访问和多轮订正。[接口用例](https://github.com/Hilarious12138/campusclaw-plus/blob/main/apitest/cases/api/assignments/POST.py) · [浏览器用例](https://github.com/Hilarious12138/campusclaw-plus/blob/main/apitest/assignment-browser.mjs)
- **审核记录**保存发现的问题、通过判据与复验结果。[六份审核记录](https://github.com/Hilarious12138/campusclaw-plus/tree/main/reports)
- **风险验证记录**归档并发、事务和权限的实测结果。[并发](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-concurrency.md) · [事务](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-transaction.md) · [权限](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-authz.md)
- **性能采样**记录并发交卷和异步入队的响应时间。[采样记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/bench.md)
- **验收脚本**串联测试、安全扫描和 Docker 验收。[本地入口](https://github.com/Hilarious12138/campusclaw-plus/blob/main/Makefile) · [持续集成配置](https://github.com/Hilarious12138/campusclaw-plus/blob/main/.github/workflows/check.yml)
- **部署说明**给出启动、健康检查和复跑步骤。[部署文档](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/deployment.md)

### 七类检查手段与判据

- **接口**　用合法和非法请求检查参数、响应及追踪标识。空题列表应返回 `400` 和 `INVALID_ARGUMENT`，响应头与正文的请求 ID 应一致。
- **业务**　按师生操作顺序走完发布、交卷、退回和重交。教师应能批复第二轮订正，学生仍能查看首轮记录。
- **数据库**　对照接口结果查库，并模拟写入中断。退回订正时若审计写入失败，原答案应保留，退回历史新增 0 行。
- **公共函数**　用正常、边界和非法输入验证共用判分逻辑。等值分数应得满分，数值错误应得 0 分，无法可靠判定的答案应转教师批阅。
- **错误处理**　模拟模型限流和无效响应，检查错误码和调用次数。两种情况均应返回 `503`，各只调用上游 1 次。
- **安全**　切换角色、班级和资源归属测试授权。学生执行教师批阅应收到 `403`；外班访问和资源不存在应同样返回 `404`。
- **性能**　将后台嵌入服务延迟设为 10 秒和 30 秒，每组提交 20 次。两组从发出请求到收到入队回执的 P95 均应低于 1 秒。

## 3. 审核记录

Harness 对照规约辅助审查源码，开发者确认业务判据，自动化测试验证实际行为。B01 核对接口和数据库，B02 验证师生在浏览器中的操作，A01 验证后台任务的入队、处理和消息重投。

### 3.1 普通 HTTP 环境下能否保存作业草稿

B02 模拟教师保存草稿，等待 30 秒仍未看到成功提示。排查发现，生成草稿编号的方法要求浏览器处于安全上下文。更换生成方法后，同一环境中教师成功保存并发布作业，学生随后完成交卷。[评审 01](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-01.md)

### 3.2 后台处理变慢或消息重投时，任务能否正常完成

源码复核发现，请求可能在设定时限前超时，已处理的消息也会重复等待确认。修复后，A01 的 10 秒和 30 秒延迟用例均通过。两组消息各投递两次，数据库各保留一份结果。[评审 02](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-02.md)

### 3.3 验收程序能否识别漏跑的测试

测试脚本分别向汇总程序提供缺失和完整的阶段记录。必测记录全部缺失时，程序将 22 项列为阻塞，以退出码 1 结束；提供全部 22 项的通过记录后，退出码为 0。[评审 03](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-03.md)

### 3.4 生成订正提示时，系统何时调用模型

B01 用测试替身计数。学生有权访问且能查到讲义依据时，对话调用 1 次、嵌入调用 0 次，输出上限为 200 tokens；越权或无依据时，模型调用数均为 0。B02 验证学生能从提示打开引用的讲义片段。[评审 04](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-04.md)

### 3.5 从学生交卷到教师批复，环节之间衔接是否流畅

开发者切换师生角色走查同一份作业，发现双方都要逐份查找待办。改进后，B02 验证学生交卷后作业移出未交列表，教师可从待办直达答卷。B01 中两题订正先后经确认、退回，待批复题数从 2 降至 1，再降至 0。[评审 05](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-05.md)

### 3.6 固定验收脚本版本，确保复跑结果可追溯

早期验收直接使用开发目录中的脚本。一次运行中脚本被修改，Shell 后续读取位置发生偏移，验收中断。此后每轮都在指定提交的干净克隆中执行。脚本复核确认，报告原件与公开摘要均指向 `717c14c5`，22 项全部通过，原件的 SHA-256 与摘要一致。[评审 06](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-06.md)

## 4. 高风险三查

### 4.1 并发：重复请求和冲突操作如何处理

并发检查关注两种情况：同一操作重复提交，应只生效一次；两个操作互相冲突，应只有一个成功。测试脚本对同一份作业同时提交 20 次，返回的答卷 ID 全部相同，数据库只新增 1 份答卷。同一轮订正同时收到“确认”和“退回”请求时，一个成功，另一个返回 `409`，答卷只保留一种批复结果。[并发验证记录](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1/reports/risk-concurrency.md)

### 4.2 事务：一次操作涉及多处写入，失败后能否完整回滚

发布批阅和退回订正都需要同时更新业务记录并写入审计。测试在隔离数据库中模拟审计写入失败，随后查询答卷、反馈和退回历史。两项操作均返回 `503`。批阅发布失败后，两题反馈均未写入，答卷仍待批阅；订正退回失败后，学生原答案保留，退回历史新增 0 行。[事务验证记录](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1/reports/risk-transaction.md)

### 4.3 权限：谁可以查看或处理哪份教学记录

权限检查同时核对用户角色、所属班级和记录归属。测试使用不同身份访问同一份答卷，检查接口是否允许操作，以及响应是否泄露答卷内容。实测学生调用教师批阅接口返回 `403`；同班其他学生和外班用户读取该答卷均返回 `404`。学生查看错题本时，列表中只出现本人的记录。[权限验证记录](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1/reports/risk-authz.md)

**复跑方式**　在交付版本 `81e56e1` 的仓库根目录运行 `sh scripts/integration.sh`，可在 B01 接口与数据库测试结果中核对上述用例。[验收入口](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1/scripts/integration.sh)

## 5. 门禁与演示

项目门禁至少发现 **4 个不同问题，修复后 4 项对应检查全部转绿**。按问题计数，安全扫描发现 Go 标准库和消息队列客户端两处依赖问题；浏览器检查发现教师保存草稿和错题本按作业筛选两处问题。[依赖扫描](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/verification/security-fix-history.json) · [草稿复验](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-01.md) · [筛选复验](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/reviews/2026-12-08-modernize-teaching-dashboard.md)

以 Go 标准库漏洞为例，提交 `c12222c` 的 22 项验收中已有 21 项通过，但安全扫描检出 `GO-2026-6859`，整轮以退出码 1 结束。升级至 Go 1.27.4 后，在干净克隆 `c1a2ecb` 中重新运行 `sh scripts/integration.sh`，22 项全部通过，退出码为 0。交付 PR #12 的 `check` 和 `grade` 也均已通过。[门禁红绿记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/gate-red-green.md) · [PR 检查](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/48117472128)

**演示与复跑**　录屏展示师生操作和 `make check` 的验收结果。从仓库根目录执行 `git checkout --detach 81e56e1` 后运行 `make check`，即可复验交付版本。[演示录屏（北大网盘）](https://disk.pku.edu.cn/link/AR317F2ED116D44159881FF6AF2886DCB8)

## 6. 复盘

### 6.1 单项功能通过验收，功能之间衔接流畅性仍需人工复核

AI 按规约实现了发布、批阅和订正，单项测试也都通过。切换师生角色走完同一份作业，才发现教师要逐份打开答卷才能找到待批复的题，学生也要逐份查看作业才知道哪份没交。按角色增加待办和直达入口后，验收多问了两个问题：上一人办完，下一人能否找到该做的事？处理完成后，这件事能否及时移出待办？[人工复核](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-05.md)

### 6.2 检索方式不当导致讲义引用错误

“计算 36 + 18”曾引用方程讲义。沿引用回查发现，系统用整句题干做关键词检索，题干没有“进位加法”一词，却直接采用了首个结果。修复后先根据个位相加是否进位识别知识点，再从前五个候选中核对标题或正文。同题复验引用《两位数进位加法.txt》，原文能支持检查进位的提示。[引用复验](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/reviews/2026-12-08-add-teaching-worklists.md)

### 6.3 固定验收脚本版本，确保复跑结果可追溯

先跑完一轮，根据报告改进脚本，再用新版本复跑。早期那次中断暴露了一个问题：如果运行中还能改脚本，即使保留日志，也很难还原当时究竟执行了哪版。现在改动留在开发目录，提交后再启动下一轮验收，每轮分别记录提交号、命令、退出码和日志。这样可以回到失败版本重现问题，也能指出从哪一版开始通过。[脚本复核](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-06.md)
