# 作业与错题本复验

验证日期为 2026-12-04（Asia/Shanghai）。受验代码 `bf56689b0f1827c8c57185ce5ad2397e14c2f64a`，Linux arm64 容器和本机 Chrome。

| 命令 | 实际结果 |
|---|---|
| `openspec validate --all --strict` | 10 项通过。 |
| `make acceptance` | 退出 0。独立本机 Compose 中 9 条探测、数据库恢复、日志、端口与真实 Chrome 检查通过。 |
| `sh scripts/integration.sh` | 退出 1。Docker 验收 21 项通过、1 项失败。B01、B02 和所有现有队列检查通过。唯一失败 C07 来自 `vuln.go.dev` 公告下载返回 EOF。 |
| `make check` | make 退出 2。静态检查、Go race/vet、前端构建、规约和 npm 审计通过。Go 审计安装入口请求 `proxy.golang.org` 返回 EOF，完整门禁未通过。 |

基线 `b03d3c6` 的 `make check` 已在同一个 Go 下载步骤失败。基线 Docker 运行的共享 clone 还导致容器无法读取 Git 对象，复验改成完整 clone 后 C01 通过。复验宿主 `git status --short` 无输出。报告容器因 `.dockerignore` 排除已追踪的 `reports/` 摘要，会把这些文件显示为删除并报告 `source_dirty=true`。已在同一镜像重新查询，差异仅是这些摘要路径。

| 场景 | 可复测证据 |
|---|---|
| S01 草稿与发布 | B01 核对教师发布、学生草稿 404 及跨班拒绝，B02 真实界面保存草稿并发布。 |
| S02 提交 | B01 同内容 20 并发同 ID、数据库 1 行，截止后首次提交及改写原答案均 409。 |
| S03 批阅 | B01 发布、同请求重放、同班他人及跨班拒绝、审计失败 503 后两题均未写入。 |
| S04 订正 | B01 和 B02 走通学生提交、教师确认及原答案和订正对照。 |
| S05 错题 | B01 检查个人范围、筛选、唯一题目和讲义出处，B02 截获实际错题本且验证 320px 不溢出。 |

用例在 `apitest/cases/api/assignments/POST.py` 和 `apitest/assignment-browser.mjs`，纳入上述 Docker 命令。原始报告、请求追踪及三张业务截图生成在 `reports/acceptance-*/`。接口并发采样在相同目录的 `api/assignment-evidence.json`。摘要见 [评审记录](../reviews/2026-12-04-add-assignment-feedback.md)、[浏览器返工](../../reports/review-01.md)、[并发采样](../../reports/bench.md)。

另以 `AI_ENABLED=false` 在独立项目将旧库升级：升级前作业表为零，升级后新增三个作业表，四个既有账号的用户名、角色和班级保持。真实关键词入库，以及人工批阅、订正、错题本链路通过。生产备份恢复、真实 AI 批阅、独立人类评审和本轮 CI 仍待完成。

## 数学自动批改

使用 `sh scripts/grade.sh` 复测 B01，接口和数据库断言由 [math_grading_cases.py](../../apitest/math_grading_cases.py) 执行。该案例结果列在 `api/assignment-evidence.json` 的 `math_grading` 节点。

## 整卷评语验收映射

| 能力 | B01 断言 |
| --- | --- |
| R1 生成整卷草稿 | 两题只产生一次模型请求。逐题检查题序、截断范围、评分输入和模型审计，对照学生响应及数据库确认草稿未发布。 |
| R1 权限和失败 | 匿名 401、学生 403、跨班及不存在 404，模型调用数保持原值。模型限流、无效 JSON 或评语数量错误返回 503。 |
| R2 独立发布 | 编辑后提交的文本出现在答卷和错题本，原分数、来源和待订正状态仍能读到。同内容重放只保留一个修订与一条发布审计。旧版本返回 409，空白、超长或数量不符返回 400。 |
| R2 混合批阅与回滚 | 系统分和教师人工分分别为 100、80，两条评语同批发布。审计表不可写时，两条发布路径均回滚。 |

[assignment_comment_cases.py](../../apitest/assignment_comment_cases.py) 将结果写入 `api/assignment-evidence.json` 的 `assignment_comments` 节点。这里使用受控的模型替身，调用真实供应商的记录另行归档。

B02 在真实 Chromium 依次检查待批阅卷生成草稿、修改并连同批阅发布、已批阅时单独发布新版评语，然后核对原分数和学生错题本。浏览器还注入一次 503，检查已输入的评语仍可发布。图像证据为 `assignment-comment-draft.png` 与 `assignment-comment-published.png`。

| 规约场景 | 验收判据 |
|---|---|
| R2 标准答案与查询权限 | 无评分点能创建自动批改题。零分母、表达式、超长答案收到 400 且零作业写入。学生列表、详情和反馈不出现标准答案，跨班详情 404。 |
| R3 即时反馈与错题 | 等价分数给 100，数值不等给 0。交卷立即有批阅时间，两条结果都标记系统判分。唯一错题可进入订正并由教师确认。 |
| R3 教师接手 | 可识别的全角数字预填，含过程文字及解释题等待教师。学生发布前看不到预填数据。空评分、缺分数和越界分数均拒绝且无写入。发布后系统原分保留，每题显示实际来源。 |
| R3 重放与回滚 | 并发同内容只写入一份答卷、两条反馈。审计不可用收到 503，答卷、评分结果和反馈全回滚。判分规则版本写入数据库。 |

## 订正复判与师生待办验收

R1 由 `apitest/correction_regrade_cases.py` 验证等值答案通过、两轮自动退回、同内容重放、转人工、轮次上限、跨班与事务回滚，并核对原分数。R2 由 `apitest/worklist_cases.py` 校验角色、队列状态、分页与总数。R3 在 B02 使用真实 Chromium，从错题本打开题目并回看两轮自动退回记录。R4 在本机教学库逐主题查回原文且检查外班 404，另用独立运行核验单纯加法算式的真实 DeepSeek 提示引用进位讲义。验收记录汇入 `api/assignment-evidence.json`。
