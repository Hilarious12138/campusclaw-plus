# 项目规划

CampusClaw Plus 面向需要批阅与教辅的教师，以及需要检索讲义、练习和订正的学生。每次增量共同交付产品能力、审核记录与验证证据。

## 当前基线

已交付的学习流程覆盖本班材料入库与检索、学习助手、作业发布与批阅、订正和错题回看。Docker 自动验收使用对话与嵌入替身。订正提示的 DeepSeek 单次联调及整卷评语的调用证据分别记录在对应审核与验收记录。 [订正提示联调](reviews/2026-12-04-add-correction-hint.md#官方-deepseek-单次联调) · [作业验收](verification/assignment-feedback.md)

| 阶段 | 能力 | 建设目的 | 审核重点 | 验证证据 |
| --- | --- | --- | --- | --- |
| P0 工程基线 | 分层、配置、健康检查、日志、隔离验收 | 为后续改动提供可复验起点 | 配置缺失、默认拒绝、依赖故障、停机与脱敏 | [工程验证记录](verification/platform-foundation.md) |
| P1 班级知识库 | 登录、教师与学生权限、材料上传入库、可溯源检索 | 建立资料归属和访问边界 | 逐资源授权、索引失败补偿、并发与来源回查 | [安全与转换验收](verification/secure-platform-scenarios.md) |
| P2 AI 学习应用 | 多个 AI 应用、版本化模板、Skill 导入、MCP、流式问答 | 在本班授权资料上提供引导与引用 | 生效上下文、工具权限、引用与故障处理 | [安全与转换验收](verification/secure-platform-scenarios.md) |
| P3 作业与错题 | 作业发布、数学自动批改、教师待办、多轮订正、错题本 | 让学生从反馈定位错因、原答案和讲义出处 | 截止和状态约束、重复提交、批阅事务与个人权限 | [作业与错题本验收](verification/assignment-feedback.md) |
| P3 评语与订正提示 | 逐题评语草稿、教师编辑与发布、基于讲义的下一步提示 | 减少重复反馈工作，同时由教师决定发布内容 | 原分保留、讲义归属、模型输出与引用校验 | [整卷评语与订正验收](verification/assignment-feedback.md#整卷评语验收映射) |

后续产品方向包括按错因和题目统计学情，以及完善部署、监控与备份恢复流程。统计按班级授权、唯一事件和题目维度核对。

## 增量交付原则

- 每阶段先取最小完整能力建立change；动因、设计、验收场景和任务先于实现。
- 审核明确要保证什么、靠什么保障、何时失效、怎样修复并验证；问题反哺现有规则。
- 用自动检查验证可重复的结果，按权限、事务、并发和数据一致性复核业务风险。
- 按实际执行者和工具记录检查。例外记录原因、影响与替代检查。
- 证据注明受验提交、运行范围与环境，新增业务同步扩充相应场景与检查。

技术栈包括 React、TypeScript、Vite、Go net/http、MySQL、RabbitMQ、Qdrant、Nginx 与 Docker Compose。

审核约束见[review.md](../.agents/rules/review.md)，采用[评审模板](reviews/template.md)，验证入口见[基础能力记录](verification/platform-foundation.md)。
