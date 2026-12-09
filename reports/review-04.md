# 订正提示在什么条件下调用模型

**审核方式**　Codex 辅助源码自审、接口与浏览器脚本复验　｜　**受审对象**　订正提示的授权、讲义依据和调用次数

## 评审问题

学生点击「给我一个订正提示」时，系统应先判断其能否访问这道题、是否有可引用的讲义。还要确认上游故障时会及时结束请求，避免重复调用。

## 检查手段与通过判据

在基线 `2564d8e` 的工作树运行 `sh scripts/integration.sh`。B01 通过真实 Go 服务和 MySQL 发起请求，用对话替身记录调用次数和参数。B02 用 Chromium 从错题本生成提示并打开讲义出处。源码复核核对了发送给模型的用户数据字段，包括题干、学生答案、错因和讲义摘录。[服务实现](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/backend/internal/service/correction_hint.go) · [审核与运行记录](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/reviews/2026-12-04-add-correction-hint.md)

## 实测结果与证据

| 场景 | 通过判据 | 当轮结果 |
| --- | --- | --- |
| 本人有权访问且有讲义依据 | 对话 1 次，嵌入 0 次，输出上限 200 tokens；页面能打开引用 | B01 计数和参数一致，B02 显示提示和对应讲义片段 |
| 无权访问，或找不到讲义依据 | 两种场景的模型调用数均为 0 | 两组实测均为 0 |
| 上游限流，或返回无效事件流 | 两种场景均返回 HTTP 503，各只调用一次 | 两组实测均为 503，均未重试 |

上述路径由 B01 和 B02 验证通过。同轮完整验收为 21/22，C07 因公告源下载出错而失败。另外，`957f87ce` 在本机完成了一次 DeepSeek 联调，返回 HTTP 200，界面展示提示及《分配律讲义.md》的引用。该次联调用于确认实际服务能返回提示和出处。[替身回归与单次模型联调](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/reviews/2026-12-04-add-correction-hint.md)
