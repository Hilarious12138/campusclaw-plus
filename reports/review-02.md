# 异步任务超时与消息重投的评审

**审核方式**　Codex 辅助源码自审，A01 脚本复验　｜　**受审对象**　嵌入客户端和消息消费者

## 评审问题

源码复核发现两处等待逻辑会影响任务完成。嵌入客户端单独设置了等待响应头的时限，可能在配置允许的总时限内提前结束请求。消费者收到已处理过的消息时，还会再次等待测试配置的确认延迟。

## 检查手段与通过判据

在 `make check` 中运行 A01，分别让嵌入替身延迟 10 秒和 30 秒。慢请求须在允许的时限内完成。再在任务写入结果后、消息得到确认前中断消费者；恢复后，RabbitMQ 应重新投递，MySQL 中同一任务仍只有一份结果。观察投递次数和结果行数，才能判定重投确实发生且没有重复写入。[异步验收用例](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/apitest/async_cases.py) · [A01 验收入口](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/scripts/grader.mjs)

## 实测结果与证据

`726259b` 将等待响应头的时限与配置的总时限对齐，并让已经处理的消息跳过测试延迟，直接确认。提交 `717c14c5` 的 Linux arm64 Docker 验收中，10 秒组和 30 秒组的工作任务分别耗时 10,030 毫秒和 30,033 毫秒。两组的消息投递次数均从 1 增至 2，最终各保留一份结果。A01 通过，`make check` 退出 0。该轮原始采样位于 `reports/acceptance-20261106T163702Z-99671/async-{10000,30000}.json`。[修复记录](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/reports/review-02.md) · [该轮验收摘要](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/verification/secure-platform-result.json)
