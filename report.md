# CampusClaw Plus 项目报告

<div class="report-meta">
<p>个人项目 · 需求、开发与验收由同一维护者承担 · 2026 年 12 月 9 日</p>
<p><a href="https://github.com/Hilarious12138/campusclaw-plus">GitHub 仓库</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/pull/12">交付 PR #12</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/81e56e1f3a6568156f1c23b8dc4811f77a4f5255">交付版本 81e56e1</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/main/reports">支撑记录</a></p>
</div>

## 1. 一句话介绍

CampusClaw Plus 是一套面向开展班级数学练习的教师和学生的教学平台，提供本班讲义检索、作业发布、客观数学题自动批改和多轮错题订正，解决教师需要逐份查找待批答卷和待确认订正、学生收到反馈后难以定位错因和讲义依据的问题。

## 2. AI 写了什么

项目用 **Codex** 作为 Harness，协助生成代码、OpenSpec 规约及以下交付产物。

- **工程规则** 约定八类规范和开发流程。位置见 [AGENTS.md](https://github.com/Hilarious12138/campusclaw-plus/blob/main/AGENTS.md) 与 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/main/.agents/rules/review.md)。
- **测试用例** 覆盖重复交卷、越权和多轮订正。位置见 [接口用例](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/cases) 与 [浏览器脚本](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/assignment-browser.mjs)。
- **评审记录** 保存核查判据和复验结果。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/main/reports) 的 `review-01.md` 至 `review-06.md`。
- **风险验证** 记录并发、事务和权限的实测。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/main/reports) 的 `risk-*.md`。
- **性能采样** 记录并发提交和入队 P95。位置见 [bench.md](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/bench.md) 与 [grader.mjs](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/scripts/grader.mjs)。
- **验证编排** 串联测试、安全扫描与 Docker 验收。入口见 [Makefile](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/Makefile) 与 [check.yml](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.github/workflows/check.yml)。
- **部署说明** 交代启动、健康检查及复验。位置见 [README.md](https://github.com/Hilarious12138/campusclaw-plus/blob/main/README.md) 与 [部署文档](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/deployment.md)。

### 七类检查手段与判据

Codex 对照规约审查源码，维护者确认业务判据，再由自动化测试验证实际行为。下文的 B01 表示接口与数据库测试，B02 表示浏览器流程测试，A01 表示异步任务测试。

- **接口｜没有题目的作业能否被拦下？** B01 提交空题列表，应返回 `400` 和 `INVALID_ARGUMENT`，响应正文与响应头的请求 ID 应一致。
- **业务｜订正被退回后，学生能否继续完成作业？** B02 在浏览器走完发布、交卷、退回和重交。教师应能确认第二轮订正，学生仍能查看首轮记录。
- **数据库｜退回操作能否完整回滚？** B01 模拟审计写入失败。接口应返回 `503`，原订正答案保留，退回历史新增 `0` 行。
- **公共函数｜数学判分能否区分答对、答错和需人工判断？** Go 单测输入三类答案：等值分数应得满分，数值错误应得 0 分，非法算式应转教师批阅。
- **错误处理｜模型异常时会不会重复调用？** B01 分别模拟上游限流和无效事件流。两种情况均应返回 `503`，每种情况只调用上游 `1` 次。
- **安全｜谁有权退回一道题的订正？** B01 用三个身份对同一答卷提交退回请求。学生应收到 `403`，外班教师应收到 `404`，本班教师应能成功退回。
- **性能｜后台处理变慢时，用户多久能拿到回执？** A01 将嵌入延迟分别设为 10 秒和 30 秒，每组提交 20 次。两组入队回执的 P95 均须低于 1 秒。

## 3. 审核记录

Codex 对照规约复核源码，维护者走查师生交接，脚本验证运行结果和报告归属。 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/main/.agents/rules/review.md)

### 3.1 普通 HTTP 保存草稿

**手段** B02 用 Chromium 从 `http://web` 保存草稿。 **对象** `Assignments.tsx` 的 ID 生成。  
**判据** 显示「草稿已保存」，随后可发布和交卷。 **结果** 首次等待 30 秒超时，更换随机数 API 后 B02 通过并纳入回归。 [评审 01](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-01.md)

### 3.2 异步超时与消息重投

**手段** Codex 读代码，`make check` 跑 A01。 **对象** `index.go` 的响应头时限与 `rabbit.go` 的重投确认。  
**判据** 30 秒模拟响应可完成，重投仅保留一份结果。 **结果** 修复时限与重复等待后，A01 两档通过。 [评审 02](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-02.md)

### 3.3 验收脚本的失败判定

**手段** `make check` 运行汇总与扫描反例。 **对象** `test_grader.mjs` 和 `check.py`。  
**判据** 用例失败、漏跑、清理失败或命中测试密钥均须退出非零。 **结果** 反例均被拦截，密钥标记存在和移除时分别退出 1、0。 [评审 03](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-03.md)

### 3.4 订正提示的模型调用边界

**手段** B01 核对替身调用，B02 检查引用。 **对象** `correction_hint.go` 与资料授权。  
**判据** 授权且命中时对话 1 次、嵌入 0 次、上限 200 tokens，越权或无依据时不调用，异常只调用 1 次并返回 503。 **结果** B01 全部达标，B02 显示讲义出处。 [评审 04](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-04.md)

### 3.5 从学生交卷到教师批复，环节之间衔接是否流畅

**手段与对象** 我按师生角色走查同一份作业。**判据与结果** 交卷后未交条目应消失，教师应能从待办直达题目。B02 验证了两处入口；B01 中两题订正经一题确认、一题退回，待批复题数从 2 降至 1，再降至 0。 [评审 05](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-05.md)

### 3.6 固定验收脚本版本，确保复跑结果可追溯

**手段与对象** 用脚本比对验收原件与公开摘要。**判据与结果** 提交号、工作树状态、逐项结果及原件哈希均须相符。复核结果为 `717c14c5`、干净工作树、22 项通过，SHA-256 一致。 [评审 06](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-06.md)

## 4. 高风险三查

在交付版本 `81e56e1` 根目录运行 `sh scripts/integration.sh`，B01 在隔离 Docker 中复跑三项。结果位于 `reports/acceptance-*/api/assignment-evidence.json`。 [验收入口](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/scripts/integration.sh) · [B01 用例](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/apitest/cases/api/assignments/POST.py)

### 4.1 并发 · 同轮确认和退回

**手段** 并行发送两次 HTTP 请求，再读取答卷。  
**对象** 同一题、同一轮订正的确认和退回。  
**判据** 一次 200、一次 409，确认与退回只写入一种结果。  
**结果** 实得 200 和 409 各一次，数据库只保留一种结果。 [并发记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-concurrency.md)

### 4.2 事务 · 退回时审计写失败

**手段** 在隔离 MySQL 中暂时移开审计表，发起退回并查库。  
**对象** 当前订正答案、退回历史及审计写入。  
**判据** 返回 503，原订正答案保留，历史新增 0 行。  
**结果** 实得 503，原答案可读，历史 0 行。恢复审计后退回成功。 [事务记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-transaction.md)

### 4.3 权限 · 仅本班教师可退回

**手段** 用本班学生、外班教师、本班教师依次提交退回请求。  
**对象** 同一份 A 班答卷的待批复订正。  
**判据** 学生 403，外班教师 404，本班教师提交有效轮次获 200。  
**结果** 实测 403、404、200，分别符合预期。 [权限记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/risk-authz.md)

## 5. 门禁与演示

**红灯 · 阻断本地发布验收** 在 `c12222c` 运行 `sh scripts/integration.sh`，C07 在 Go 1.27.3 中检出可达漏洞 GO-2026-6859。**21 项通过、1 项失败，退出码 1**。 [原始结果摘要](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/gate-red-green.md)

**绿灯 · 同判据复跑** `596855d` 升级并锁定 Go 1.27.4 镜像。再次运行同一验收，C07 通过，**22 项通过、失败与阻塞各 0，退出码 0**。PR #12 的 `check` 和 `grade` 均通过，随后合入主干。 [绿灯记录](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/48117472128) · [主干规则](https://github.com/Hilarious12138/campusclaw-plus/rules/26003569)

**复跑** 克隆仓库后执行 `git checkout --detach 81e56e1`，再运行 `make check`。录屏展示了该命令和 22 项通过的结果。 [部署说明](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/deployment.md)

**演示录屏** [2601210321-郭地-演示录屏.mp4（北大网盘）](https://disk.pku.edu.cn/link/AR317F2ED116D44159881FF6AF2886DCB8)

## 6. 复盘

### 6.1 单项功能通过验收，功能之间衔接流畅性仍需人工复核

AI 能按规约实现功能，也能依据既定标准完成单项验收。早期的作业发布、批阅和订正都能独立运行，但当我分别以教师和学生的身份走完同一份作业时，才发现功能之间的衔接不符合实际操作习惯。教师要逐份打开答卷才能找到待批复的题，学生也要逐份查看作业才能确认哪些还没交。我们据此增加了按角色区分的待办，显示待处理的份数和题数，并提供直达作业或题目的入口。此后验收沿着同一份作业走完整程，每次交接都检查接手的人能否找到任务，以及处理完的事项是否及时移出待办。 [人工复核](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-05.md)

### 6.2 检索方式不当导致讲义引用错误

测试「计算 36 + 18，只填得数」时，订正提示引用了一份方程讲义。沿引用打开原文，再回查检索结果，发现系统直接用整句题干做关键词检索。题干里没有「进位加法」这个知识点，排在首位的方程片段也未经主题核对就被用作依据。修复后，系统先根据个位相加是否需要进位识别知识点，再用「进位加法」检索，从前五个候选中选取标题或正文含有该知识点的片段。用同一道题复验，引用落到了《两位数进位加法.txt》，原文能够支撑提示中建议检查的进位步骤。 [引用复验](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/reviews/2026-12-08-add-teaching-worklists.md)

### 6.3 固定验收脚本版本，确保复跑结果可追溯

验收按轮次推进。先完整执行一轮，根据报告定位问题并改进脚本，再用新版本运行同一套验收。早期有一次，验收尚未结束，执行中的脚本文件就被修改了。Shell 继续读取改动后的文件时发生位置偏移，导致验收中途报错，当轮结果也无法对应到一份确定的脚本版本。此后，我们把修改留在开发目录，每轮验收都从指定 Git 提交的干净克隆启动。修复形成新提交后，用同一条命令复跑，并分别保留两轮的提交号、退出码和日志，以便查清失败发生在哪个版本、哪次修复让检查通过。 [脚本复核](https://github.com/Hilarious12138/campusclaw-plus/blob/main/reports/review-06.md)
