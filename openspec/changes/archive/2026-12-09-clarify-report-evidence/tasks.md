## 1. 规约与证据基线

- [x] 1.1 记录报告范围和可复核判据，执行 `openspec validate --all --strict`。

## 2. 报告与验收文案

- [x] 2.1 对照 R1 核对报告、支撑链接和项目文档，运行 `git diff --check`。
- [x] 2.2 对照 R1 核对自动报告的范围和退出行为，运行 `node --test scripts/test_grader.mjs`。
