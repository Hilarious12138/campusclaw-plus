# 作业并发复测

2026-12-04（Asia/Shanghai），提交 `bf56689`，Docker Linux arm64，真实 Go HTTP 和 MySQL。

运行 `sh scripts/integration.sh`。B01 的 `apitest/cases/api/assignments/POST.py` 用 20 个线程同时重放同一学生、同一作业、同一答案的请求。判据是全部返回成功、请求得到同一提交 ID、数据库只保存一条记录。

实际结果：20 个请求，1 个提交 ID，1 条数据库记录，P95 **8.60ms**，最长 **9.54ms**。每个耗时由客户端从发出请求到完成响应断言测量，按 20 个样本的第 19 位取 P95。原始样本及数据库断言摘要随验收生成 `reports/acceptance-*/api/assignment-evidence.json`。

这个样本用于验证并发重放和响应时间。多学生同时提交的吞吐、长时间压测和生产容量尚未测量。材料后台处理有独立的 A01 两组判据。
