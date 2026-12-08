# CampusClaw Plus 项目报告

<div class="report-meta">
<p>个人项目 · 需求、开发与验收由同一维护者承担 · 2026 年 12 月 8 日</p>
<p><a href="https://github.com/Hilarious12138/campusclaw-plus">GitHub 仓库</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/pull/12">交付 PR #12</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed">交付版本 7936506</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports">支撑记录</a></p>
</div>

## 1. 一句话介绍

CampusClaw Plus 帮助教师发布和批阅班级作业，让学生按本班讲义和教师反馈逐轮订正并回看记录。

## 2. AI 写了什么

项目用 **Codex** 作为 Harness，协助生成代码、OpenSpec 规约及以下交付产物。

- **工程规则** 约定八类规范和开发流程。位置见 [AGENTS.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/AGENTS.md) 与 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.agents/rules/review.md)。
- **测试用例** 覆盖重复交卷、越权和多轮订正。位置见 [接口用例](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/cases) 与 [浏览器脚本](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/assignment-browser.mjs)。
- **评审记录** 保存核查判据和复验结果。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports) 的 `review-01.md` 至 `review-04.md`。
- **风险验证** 记录并发、事务和权限的实测。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports) 的 `risk-*.md`。
- **性能采样** 记录并发提交和入队 P95。位置见 [bench.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/bench.md) 与 [grader.mjs](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/scripts/grader.mjs)。
- **验证编排** 串联测试、安全扫描与 Docker 验收。入口见 [Makefile](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/Makefile) 与 [check.yml](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.github/workflows/check.yml)。
- **部署说明** 交代启动、健康检查及复验。位置见 [README.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/README.md) 与 [部署文档](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/docs/deployment.md)。

### 七类检查手段

**接口** B01 核对非法参数和状态码。**业务** B02 对照规约检查流转。**数据库** 注入故障查回滚，`EXPLAIN` 查索引。  
**公共函数** Go 单测查时限和空配置。**错误处理** 模拟上游异常，核对 503 和调用数。  
**安全** 复跑越权反例，扫描密钥与依赖。**性能** A01 检查入队 P95 是否低于 1 秒。

## 3. 审核记录

Codex 对照规约自审，脚本复跑并核对数据库，维护者确认验收范围。独立人工交叉评审待完成。 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.agents/rules/review.md)

### 3.1 普通 HTTP 保存草稿

**手段** B02 用 Chromium 从 `http://web` 保存草稿。 **对象** `Assignments.tsx` 的 ID 生成。  
**判据** 显示「草稿已保存」，随后可发布和交卷。 **结果** 首次等待 30 秒超时，更换随机数 API 后 B02 通过并纳入回归。 [评审 01](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/review-01.md)

### 3.2 异步超时与消息重投

**手段** Codex 读代码，`make check` 跑 A01。 **对象** `index.go` 的响应头时限与 `rabbit.go` 的重投确认。  
**判据** 30 秒模拟响应可完成，重投仅保留一份结果。 **结果** 修复时限与重复等待后，A01 两档通过。 [评审 02](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/review-02.md)

### 3.3 验收脚本的失败判定

**手段** `make check` 运行汇总与扫描反例。 **对象** `test_grader.mjs` 和 `check.py`。  
**判据** 用例失败、漏跑、清理失败或命中测试密钥均须退出非零。 **结果** 反例均被拦截，密钥标记存在和移除时分别退出 1、0。 [评审 03](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/review-03.md)

### 3.4 订正提示的模型调用边界

**手段** B01 核对替身调用，B02 检查引用。 **对象** `correction_hint.go` 与资料授权。  
**判据** 授权且命中时对话 1 次、嵌入 0 次、上限 200 tokens，越权或无依据时不调用，异常只调用 1 次并返回 503。 **结果** B01 全部达标，B02 显示讲义出处。 [评审 04](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/review-04.md)

## 4. 高风险三查

在交付版本 `7936506` 根目录运行 `sh scripts/integration.sh`，B01 在隔离 Docker 中复跑三项。结果位于 `reports/acceptance-*/api/assignment-evidence.json`。 [验收入口](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/scripts/integration.sh) · [B01 用例](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/cases/api/assignments/POST.py)

### 4.1 并发 · 同轮确认和退回

**手段** 并行发送两次 HTTP 请求，再读取答卷。  
**对象** 同一题、同一轮订正的确认和退回。  
**判据** 一次 200、一次 409，确认与退回只写入一种结果。  
**结果** 实得 200 和 409 各一次，数据库只保留一种结果。 [并发记录](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/risk-concurrency.md)

### 4.2 事务 · 退回时审计写失败

**手段** 在隔离 MySQL 中暂时移开审计表，发起退回并查库。  
**对象** 当前订正答案、退回历史及审计写入。  
**判据** 返回 503，原订正答案保留，历史新增 0 行。  
**结果** 实得 503，原答案可读，历史 0 行。恢复审计后退回成功。 [事务记录](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/risk-transaction.md)

### 4.3 权限 · 仅本班教师可退回

**手段** 用本班学生、外班教师、本班教师依次提交退回请求。  
**对象** 同一份 A 班答卷的待批复订正。  
**判据** 学生 403，外班教师 404，本班教师提交有效轮次获 200。  
**结果** 实测 403、404、200，分别符合预期。 [权限记录](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/risk-authz.md)

## 5. 门禁与演示

**门禁** 克隆仓库后执行 `git checkout --detach 7936506`，再运行 `make check`，其中包含 `make check-security`。主干要求 `check` 与 `grade` 通过。PR #12 两项均通过，Linux Docker 验收 **22 通过、0 失败、0 阻塞**。录屏所用本机版本也通过了 22 项 Docker 验收。C07 曾因 Go 可达漏洞退出 1，`596855d` 升级并锁定镜像后复跑通过。最终 Go 可达漏洞和 npm 高危均为 0。 [部署说明](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/docs/deployment.md) · [红绿记录](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/gate-red-green.md) · [CI 结果](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/47657166959) · [主干规则](https://github.com/Hilarious12138/campusclaw-plus/rules/26003569)

**演示录屏** [2601210321-郭地-演示录屏.mp4（北大网盘）](https://disk.pku.edu.cn/link/AR317F2ED116D44159881FF6AF2886DCB8)

## 6. 复盘

### 6.1 混合批阅保留教师判断

演示中，同一份减法卷的得数题由规则判分，过程题由教师批阅，AI 草稿由教师修改后发布。原卷成绩和多轮订正分别保留，让教师能看出学生第一次卡在哪一步，以及后来怎样改对。今后扩展题型，先界定哪些答案能用明确规则复核，再决定是否自动处理。

### 6.2 验收具体到一次师生交接

教师退回后，学生能看到具体改哪里并继续作答。学生重交后，教师能找到待批复的同一题，确认后两轮记录仍可回查。权限用同一份作业和讲义做对照，本班可读、外班返回 404，同时验证外班能读取自己的作业和讲义。后续每次改动待办或错题状态，都沿用这组交接和权限断言。 [浏览器用例](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/assignment-browser.mjs)

### 6.3 下一轮检验 AI 能否帮助学生改对

真实模型已验证提示能引用班级讲义。下一轮用难度相近的练习做小范围试用，分别记录使用教师批注、加用 AI 提示时，首次被退回的题在下一轮通过的比例。抽查讲义能否支撑提示、提示有无提前给出答案、无依据时是否如实说明，用这些结果判断应先改检索还是提示词。 [真实模型记录](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/docs/reviews/2026-12-04-add-correction-hint.md)
