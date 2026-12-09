# CampusClaw Plus

面向班级教学的智能教学平台，连接讲义检索、辅助学习、作业批改与错题订正。

## 项目状态

采用React、Go分层后端、MySQL、Nginx与Docker Compose，提供教师/学生身份、本班材料、可溯源检索、可靠异步任务及操作审计。

多应用、提示词、Skill、MCP 与流式会话支持按需配置。默认部署的 AI API 配置留空。在关闭 AI 问答和订正提示时，材料与关键词检索可独立使用。Docker 自动验收使用对话和嵌入替身检查调用流程。DeepSeek 的实际测试见订正提示及逐题评语审核记录。

作业支持本班发布、文本作答、数学自动批改、教师批阅、学生订正与个人错题本。整数、小数、分数及简单单变量答案按精确数学规则判分。全部题目可判定时，提交后立即看到反馈。开放题和无法识别的答案由教师处理。启用对话模型后，教师可以在答卷详情生成整卷逐题评语草稿，修改并确认发布。已发布分数由既有判分规则和教师批阅决定。教师可以关联本班讲义切片、退回订正或确认当前轮次。错题本保留退回意见和每轮答案，并可单独开启带讲义依据的 AI 订正提示。 [作业验收映射](docs/verification/assignment-feedback.md)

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

验收创建独立环境，执行检查后清理测试容器与卷，保留 `reports/acceptance-*/report.html` 和 `report.json`。报告包含逐项判据、结果、截图和本轮运行环境。必测失败、漏跑或清理失败均返回非零退出码。覆盖工程、业务安全、真实队列故障与浏览器检查，对话和嵌入替身在报告中单独标注。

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

交付 PR #12 的 GitHub Linux 检查通过，Docker 验收 22 项通过。服务与浏览器运行在真实容器中，对话及嵌入使用替身。[CI 结果](https://github.com/Hilarious12138/campusclaw-plus/actions/runs/48117472128)与[验收摘要](docs/verification/secure-platform-result.json)记录各轮受验版本和执行范围。

作业功能的运行结果、用例与限制见[作业与错题本复验](docs/verification/assignment-feedback.md)。

订正提示的实际调用参数、画面和限制见[订正提示评审](docs/reviews/2026-12-04-add-correction-hint.md)。
