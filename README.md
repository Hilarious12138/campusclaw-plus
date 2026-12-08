# CampusClaw Plus

面向班级教学的智能教学平台，连接讲义检索、辅助学习、作业批改与错题订正。

## 项目状态

采用React、Go分层后端、MySQL、Nginx与Docker Compose，提供教师/学生身份、本班材料、可溯源检索、可靠异步任务及操作审计。

多应用、提示词、Skill、MCP与流式会话已有配置和适配代码。默认部署的 AI API 配置留空。本机已验证一次 DeepSeek 订正提示。关闭 AI 问答和订正提示后可留空供应商配置，材料与关键词检索仍可使用。自动验收明确使用模型/嵌入测试替身，不能据此宣称真实模型效果或提示词安全已验证。

作业支持本班发布、文本作答、数学自动批改、教师批阅、学生订正与个人错题本。整数、小数、分数及简单单变量答案按精确数学规则判分。全部题目可判定时，提交后立即看到反馈；开放题和无法识别的答案由教师处理。启用对话模型后，教师可以在答卷详情生成整卷逐题评语草稿，修改并确认发布。已发布分数由既有判分规则和教师批阅决定。教师可以关联本班讲义切片、退回订正或确认当前轮次。错题本保留退回意见和每轮答案，并可单独开启带讲义依据的 AI 订正提示。学情、生产备份恢复与独立人类交叉评审见[项目规划](docs/roadmap.md)和[验收映射](docs/verification/secure-platform-scenarios.md)。

登录后进入工作台。教师查看待批阅答卷和待批复订正，学生查看未提交作业和待订正错题。监测面板同时显示待办份数、剩余题数与每份作业的待办题量，点击可直达处理页。数学订正沿用精确判分，能判定时即时通过或退回。错题本的六个标签按当前作业与错因筛选显示题数，历史答案与退回意见仍可查看。

## 部署与验收

依赖Docker Engine / Docker Desktop与Compose v2。配置说明见[部署文档](docs/deployment.md)。

```sh
docker compose up --build -d --wait
```

自动验收只需Docker Compose与系统sh。使用已有配置：

```sh
sh scripts/grade.sh
```

无须填写AI配置的隔离测试可直接运行`sh scripts/integration.sh`，自动生成临时测试配置并在结束时删除。

验收创建独立环境，执行检查后清理测试容器与卷，保留`reports/acceptance-*/report.html`和`report.json`。报告包含逐项判据、结果与截图；必测失败、未执行或清理失败均返回非零退出码。覆盖工程、业务安全、真实队列故障与浏览器检查；报告明确标注替身与未验证范围。

## 项目结构

- `frontend/`：React 18、TypeScript、Vite。
- `backend/`：Go、标准库net/http、MySQL适配。
- `deploy/`：镜像构建与Nginx配置。
- `openspec/`：能力规约与变更归档。
- `scripts/`：检查、测试和自动验收。
- `docs/`：规划、部署、审核与验证记录。

## 工程流程

开发前阅读[AGENTS.md](AGENTS.md)，先完成变更规划，再实施与验证。八类工程规范按职责读取；每次交付包含能力、审核记录与验证证据。

- [项目规划](docs/roadmap.md)
- [评审模板](docs/reviews/template.md)
- [验证记录](docs/verification/platform-foundation.md)

安全检查入口：`make check-security`。秘密扫描或漏洞失败、公告不可达最终重试失败均阻断；原始结果与前后对照保存在`reports/`。

最近机制验收：受验代码`717c14c5`，22项通过（模型/嵌入为测试替身）。[验收摘要](docs/verification/secure-platform-result.json)与[安全基线](reports/security-baseline.md)列出范围；真实AI实验、独立人类评审和异机复验尚未完成，变更继续开放。

作业功能的运行结果、用例与限制见[作业与错题本复验](docs/verification/assignment-feedback.md)。

订正提示的实际调用参数、画面和限制见[订正提示评审](docs/reviews/2026-12-04-add-correction-hint.md)。
