# 作业并发复测

2026-12-04（Asia/Shanghai），提交 `bf56689`，Docker Linux arm64，真实 Go HTTP 和 MySQL。

运行 `sh scripts/integration.sh`。B01 的 `apitest/cases/api/assignments/POST.py` 用 20 个线程同时重放同一学生、同一作业、同一答案的请求。判据是全部返回成功、请求得到同一提交 ID、数据库只保存一条记录。

实际结果：20 个请求，1 个提交 ID，1 条数据库记录，P95 **8.60ms**，最长 **9.54ms**。每个耗时由客户端从发出请求到完成响应断言测量，按 20 个样本的第 19 位取 P95。原始样本及数据库断言摘要随验收生成 `reports/acceptance-*/api/assignment-evidence.json`。

这个样本用于验证并发重放和响应时间。多学生同时提交的吞吐、长时间压测和生产容量尚未测量。材料后台处理有独立的 A01 两组判据。

## 订正历史查询

Go 1.27.4 受验代码 `596855d`，真实 MySQL 演示库的历史详情查已保存的一个题序。以提交 ID 和题序为条件的 `EXPLAIN` 返回访问类型 ref、实际索引 PRIMARY、估计 1 行。这是样例查询计划，尚未测量大量历史记录下的吞吐。

同一提交 `go test -cover ./internal/config ./internal/httpapi ./internal/repository ./internal/service` 的语句覆盖率分别为 88.3%、31.9%、10.8%、8.1%。这些数字来自 Go 进程内测试，未包含独立容器 API 和浏览器用例，不据此宣称生产代码已达覆盖阈值。
