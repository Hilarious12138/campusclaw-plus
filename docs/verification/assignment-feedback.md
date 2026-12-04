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
