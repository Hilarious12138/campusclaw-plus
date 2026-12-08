## ADDED Requirements

### Requirement: H1 Give one grounded correction hint

系统 SHALL 只为本班学生本人已批阅的待订正题提供一次带出处的建议。

#### Scenario: S01 Generate grounded hint

- **GIVEN** 学生有待订正题且有本班讲义依据，独立对话开关已开启。
- **WHEN** 在错题本点击「给我一个订正提示」。
- **THEN** 对话请求恰好一次，输出参数上限为 200 tokens，界面展示提示和服务端确认的单条讲义出处，原答案及成绩不变。

#### Scenario: S02 Reject unauthorized or unavailable hint

- **GIVEN** 请求无认证、为教师、跨班、非本人，或本人错题已订正。
- **WHEN** 请求提示。
- **THEN** 依次按身份和状态返回 401、403、404、404 或 409，模型调用为零。

#### Scenario: S03 Skip calls without evidence

- **GIVEN** 待订正题找不到已授权讲义。
- **WHEN** 学生请求提示。
- **THEN** 返回 no_evidence 且无引用，模型调用为零；服务关闭或上游失败返回 503。

#### Scenario: S04 Run independently of embeddings

- **GIVEN** AI_ENABLED=false，订正开关和三个对话配置项齐备，而嵌入配置为空。
- **WHEN** 启动服务并请求提示。
- **THEN** 平台可启动，订正与既有关键词检索可用；回归证据显示本请求未触发嵌入。

#### Scenario: S05 Run a low-cost DeepSeek demonstration

- **GIVEN** 本地仅启用订正提示，配置官方 DeepSeek 对话地址和 Flash 模型。
- **WHEN** 用示例账号为合成错题请求一次提示。
- **THEN** 请求关闭思考，保持单次和 200 输出 tokens 上限。成功时返回本班讲义出处，审计中可以核对供应商返回的用量。
