# 自动验收能否拦住失败、漏跑和清理异常

**审核方式**　脚本反例测试（C08、B03）　｜　**受审对象**　验收汇总程序和秘密扫描子门禁

## 评审问题

如果必测阶段漏跑，或者最后清理环境失败，验收报告会不会仍显示通过？报告上的绿灯关系到能否发布，因此汇总程序自身也需要接受失败路径测试。

## 检查手段与通过判据

运行 `node --test scripts/test_grader.mjs`，用构造的输入分别触发正常汇总、断言失败、阶段缺失、清理失败和缺少配置五种情况。正常样本须退出 0；其余情况的被验程序须退出 1，测试脚本才会把相应反例判为通过。另用 B03 在临时目录加入一个测试标记，检查扫描器发现它时是否阻断，移除后是否放行。[汇总测试](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/scripts/test_grader.mjs) · [扫描器红绿用例](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/scripts/gate-evidence.py)

## 实测结果与证据

在 `717c14c5`，C08 的五个用例均通过。阶段文件全部缺失时，汇总报告列出 22 项阻塞并退出 1；正常样本汇总 22 项通过并退出 0。B03 加入测试标记后产生 1 条发现，扫描器退出 1；移除标记后发现数归零，退出 0。同轮完整 Docker 验收 22 项通过。[扫描器实际输出](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/reports/gate-red-green.md#安全扫描门禁红绿证明) · [该轮验收摘要](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/verification/secure-platform-result.json)
