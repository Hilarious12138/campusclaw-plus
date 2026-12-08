# CampusClaw Plus 项目报告

<div class="report-meta">
<p>个人项目 · 需求、开发与验收由同一维护者承担 · 2026 年 12 月 9 日</p>
<p><a href="https://github.com/Hilarious12138/campusclaw-plus">GitHub 仓库</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/pull/12">交付 PR #12</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/81e56e1f3a6568156f1c23b8dc4811f77a4f5255">交付版本 81e56e1</a> · <a href="https://github.com/Hilarious12138/campusclaw-plus/tree/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/reports">支撑记录</a></p>
</div>

## 1. 一句话介绍

CampusClaw Plus 面向开展班级数学练习的教师和学生，解决教师难找待批作业与待确认订正、学生难查错因与讲义出处并继续订正的问题。

## 2. AI 写了什么

项目用 **Codex** 作为 Harness，协助生成代码、OpenSpec 规约及以下交付产物。

- **工程规则** 约定八类规范和开发流程。位置见 [AGENTS.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/AGENTS.md) 与 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.agents/rules/review.md)。
- **测试用例** 覆盖重复交卷、越权和多轮订正。位置见 [接口用例](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/cases) 与 [浏览器脚本](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/apitest/assignment-browser.mjs)。
- **评审记录** 保存核查判据和复验结果。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports) 的 `review-01.md` 至 `review-04.md`。
- **风险验证** 记录并发、事务和权限的实测。位置见 [reports/](https://github.com/Hilarious12138/campusclaw-plus/tree/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports) 的 `risk-*.md`。
- **性能采样** 记录并发提交和入队 P95。位置见 [bench.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/reports/bench.md) 与 [grader.mjs](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/scripts/grader.mjs)。
- **验证编排** 串联测试、安全扫描与 Docker 验收。入口见 [Makefile](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/Makefile) 与 [check.yml](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/.github/workflows/check.yml)。
- **部署说明** 交代启动、健康检查及复验。位置见 [README.md](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/README.md) 与 [部署文档](https://github.com/Hilarious12138/campusclaw-plus/blob/793650680738f38aced0a06b9a1f78ac3fc8d8ed/docs/deployment.md)。

### 七类检查手段与判据

**接口** B01 提交空题列表，须返回 400 和 `INVALID_ARGUMENT`，请求 ID 与响应头一致。\
**业务** B02 用浏览器走发布、交卷、退回和重交，第二轮须可确认，首轮仍可查。\
**数据库** B01 让审计写入失败，退回须返回 503，原订正保留，历史新增 0 行。\
**公共函数** Go 单测校验数学判分，等值分数得满分，数值错误得 0 分，非法数式转人工。\
**错误处理** B01 模拟模型限流和无效流，两种异常均须返回 503，各只调用一次。\
**安全** B01 访问同一答卷，学生退回须返回 403，外班教师 404，本班教师可退回。\
**性能** A01 在 10 秒和 30 秒嵌入延迟下各提交 20 次，两组入队 P95 均须低于 1 秒。

## 3. 审核记录

Codex 对照规约自审，脚本复跑并核对数据库，维护者确认业务判据。 [评审规则](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/.agents/rules/review.md)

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

在交付版本 `81e56e1` 根目录运行 `sh scripts/integration.sh`，B01 在隔离 Docker 中复跑三项。结果位于 `reports/acceptance-*/api/assignment-evidence.json`。 [验收入口](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/scripts/integration.sh) · [B01 用例](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/apitest/cases/api/assignments/POST.py)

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

**红灯 · 阻断本地发布验收** 在 `c12222c` 运行 `sh scripts/integration.sh`，C07 在 Go 1.27.3 中检出可达漏洞 GO-2026-6859。**21 项通过、1 项失败，退出码 1**。 [原始结果摘要](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/reports/gate-red-green.md)

**绿灯 · 同判据复跑** `596855d` 升级并锁定 Go 1.27.4 镜像。再次运行同一验收，C07 通过，**22 项通过、失败与阻塞各 0，退出码 0**。PR #12 的 `check` 和 `grade` 均通过，随后合入主干。 [绿灯记录](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/48117472128) · [主干规则](https://github.com/Hilarious12138/campusclaw-plus/rules/26003569)

**复跑** 克隆仓库后执行 `git checkout --detach 81e56e1`，再运行 `make check`。录屏展示了该命令和 22 项通过的结果。 [部署说明](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/docs/deployment.md)

**演示录屏** [2601210321-郭地-演示录屏.mp4（北大网盘）](https://disk.pku.edu.cn/link/AR317F2ED116D44159881FF6AF2886DCB8)

## 6. 复盘

### 6.1 单项功能通过后还要走查师生流程

早期 AI 生成的作业、批阅和订正功能能独立运行。验收关注每项功能能否完成，遗漏了师生交接时怎样找到下一步。教师要逐份翻答卷找待批复的题，学生要逐个打开作业确认是否已交。加上角色待办和题目直达后，验收用同一份作业走完整程，核对下一步的入口。 [流程走查](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/docs/reviews/2026-12-08-add-teaching-worklists.md)

### 6.2 引用必须能支撑提示

早期直接采用检索首条结果，`36 + 18` 一度匹配到方程讲义。改按知识点检索并核对片段后，真实模型引用了《两位数进位加法.txt》。今后逐条核对原文能否支撑提示给出的下一步。 [引用复验](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/docs/reviews/2026-12-08-add-teaching-worklists.md)

### 6.3 固定验收版本，保留失败证据

曾在验收运行中修改脚本，造成脚本读取偏移，一次失败结果失去复现依据。之后按固定提交在干净克隆中运行。修复后开启新一轮，保留原失败日志与验收判据，便于核对变化来自哪次修复。 [验收复盘记录](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/reports/retrospective.md)
