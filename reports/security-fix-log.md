# 安全修复与验证记录

验证时间：2026-11-07（Asia/Shanghai）；受验代码：`717c14c569c67b8e02426a995159de0ee5f5d7c3`。

`make check`退出0，Docker Linux arm64独立环境22/22通过。MySQL、RabbitMQ、Qdrant、MCP及Chromium为真实容器；对话与嵌入为明确标注的测试替身。原始HTML/JSON与截图在本地`reports/acceptance-20261106T163702Z-99671/`，不进入Git。

| 范围 | 实际状态 |
|---|---|
| SEC01匿名/02归属/03角色/04现有服务写权限 | B01 通过，覆盖基线已有写接口的角色与班级授权 |
| SEC05秘密与资产 | C01/B02通过；无旧凭证迁入 |
| SEC06依赖 | AMQP1.10.0实际发现10条可达问题，升级1.16.0后0；x/crypto额外公告也升级清除 |
| SEC07审计 | B01七列、本班查询及故障回滚通过 |

新增能力的安全基线不冒充旧漏洞修复。真实依赖修复日志摘要和哈希见docs/verification/security-fix-history.json。
