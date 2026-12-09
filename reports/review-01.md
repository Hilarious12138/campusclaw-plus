# 普通 HTTP 下创建作业的浏览器复核

**审核方式**　浏览器自动化复核（B02）　｜　**受审对象**　教师保存作业草稿

## 评审问题

教师在普通 HTTP 环境中点击「保存草稿」后，页面一直未显示「草稿已保存」。这是作业流程的第一步，失败后就无法继续验证发布、交卷和批阅。

## 检查手段与通过判据

从项目根目录运行 `sh scripts/integration.sh`，由 Linux Chromium 通过 `http://web` 登录教师账号并实际保存。以页面显示「草稿已保存」、该作业随后可以发布并由学生提交为通过条件。等待超时时，沿保存操作检查前端生成草稿标识的位置。[浏览器用例](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/apitest/assignment-browser.mjs) · [作业变更审核](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/reviews/2026-12-04-add-assignment-feedback.md)

## 实测结果与证据

在 `9ac9e74`，B02 等待 30 秒后超时。保存逻辑调用了需要安全上下文的 `crypto.randomUUID()`，普通 HTTP 环境无法使用它。修复提交 `4203355` 改用 `crypto.getRandomValues()` 生成 16 字节标识。到 `bf56689`，B02 在相同环境通过，作业流程生成了三张截图。同轮完整验收为 21 项通过、1 项失败，失败项是公告源不可达的 C07。[验收记录](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/verification/assignment-feedback.md) · [同场景红绿结果](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/reports/gate-red-green.md#作业浏览器子检查2026-12-04)
