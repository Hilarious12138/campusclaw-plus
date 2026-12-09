# 固定验收脚本版本，确保复跑结果可追溯

**审核方式**　历史原件与摘要脚本比对　｜　**受审对象**　归档验收报告的版本与结果

原验收于 2026 年 11 月 7 日在 Linux arm64 容器中完成。2026 年 12 月 9 日复核该轮留存的原始报告。

## 评审问题

验收按轮次进行。先完整跑完一轮，根据报告改进脚本，再用新版本复跑。早期有一轮验收仍在执行时，正在使用的 Shell 脚本就被修改了。故障出在脚本读取阶段。文件内容改变后发生读取偏移，验收中途报错。这一轮的执行跨越了修改前后两个版本，很难根据单一版本重现失败。[当时的故障与处置记录](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/reports/retrospective.md)

随后把开发目录与验收目录分开。每轮从固定提交创建干净克隆，在其中执行同一条验收命令，把改动留在开发目录。修复形成新提交后再开一轮，各轮分别保留命令、退出码和日志。这样，看到一份报告时，可以先确定它验证了哪一版，再判断哪项修改影响了结果。

## 检查手段与通过判据

本次用脚本读取本地留存的原始 `report.json`，核对其 SHA-256、提交号、工作树状态和逐项结果，再对照仓库中的验证摘要。验收命令的退出码取自当轮执行记录。[公开验证摘要](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/docs/verification/secure-platform-result.json) · [命令及退出码](https://github.com/Hilarious12138/campusclaw-plus/blob/f1e5c7b9ce8c57f18a39b005bb7bdbaf774d1f02/reports/retrospective.md#L3-L7)

## 实测结果与证据

| 检查对象 | 通过判据 | 实际结果 |
| --- | --- | --- |
| 版本归属 | 原件与摘要指向指定提交，汇总时工作树干净 | 提交为 `717c14c5`，两份记录的 `source_dirty` 均为 `false` |
| 执行结果 | 指定提交的 `make check` 退出 0，报告中的 22 个必测项均通过 | 退出 0，22 项通过，失败和阻塞均为 0 |
| 原件一致性 | 对原件字节计算 SHA-256，与公开摘要逐位比对 | 哈希相同，为 `211ec822b83da83f30fe179f92fb450ae025ea7f9826eea8f95afe209e23fb62` |

## 复核命令

在保留原始报告的项目根目录运行以下命令。成功时输出提交号和通过项数，任一条件不符即退出非零。

```sh
python3 - <<'PY'
import hashlib, json
from pathlib import Path

raw = Path("reports/acceptance-20261106T163702Z-99671/report.json").read_bytes()
report = json.loads(raw)
summary = json.loads(Path("docs/verification/secure-platform-result.json").read_text())
commit = "717c14c569c67b8e02426a995159de0ee5f5d7c3"
counts = {"passed": 22, "failed": 0, "blocked": 0}
if hashlib.sha256(raw).hexdigest() != summary["raw_report_sha256"]:
    raise SystemExit("报告原件的哈希与公开摘要不一致")
for record in (report, summary):
    if record["source_commit"] != commit or record["source_dirty"] is not False:
        raise SystemExit("提交号或工作树状态不符")
    checks = record["checks"]
    if record["counts"] != counts or record["status"] != "passed":
        raise SystemExit("验收汇总不符")
    if len(checks) != 22 or len({c["id"] for c in checks}) != 22:
        raise SystemExit("检查项数量或编号不符")
    if any(c["status"] != "passed" for c in checks):
        raise SystemExit("逐项检查记录不符")
if {c["id"] for c in report["checks"]} != {c["id"] for c in summary["checks"]}:
    raise SystemExit("原件与摘要的检查项编号不一致")
print(f"{commit[:8]}：22 项通过，原件与公开摘要一致")
PY
```
