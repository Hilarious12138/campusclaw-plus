# 从学生交卷到教师批复，环节之间衔接是否流畅

**审核方式**　维护者人工复核，B01 和 B02 脚本佐证　｜　**受审对象**　师生之间的作业交接

## 评审问题

我复核作业流程时，关注的是上一位使用者完成操作后，下一位怎样找到需要处理的题。早期教师要逐份打开答卷，才能分清哪些需要首次批阅、哪些已经交了订正。学生也要逐份打开作业，才能确认自己还有哪些没交。这些操作都能单独完成，师生在交接时却要先花时间寻找入口。 [原有流程与改进记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/reviews/2026-12-08-add-teaching-worklists.md#实际流程与操作改进)

## 检查手段与通过判据

我据此提出两条判据。第一，师生打开工作台就能看到自己要处理的事项，并能直接进入对应答卷或题目。第二，处理一题，待办数量和学生看到的状态就应随之更新。系统随后将教师的「待批阅答卷」和「待批复订正」分开列出，学生可以从「未提交作业」进入答题，也可以从错题本查看退回原因并重新订正。 [待办验收场景](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/openspec/changes/2026-12-08-add-teaching-worklists/specs/teaching-worklists/spec.md#scenario-待办与实际状态同步)

## 实测结果与证据

- **B01 接口复验**　同一份答卷有两题提交了订正。教师确认第一题后，这份答卷仍留在待批复列表，剩余一题。教师退回第二题后，这份答卷退出列表。记录的待批复题数依次为 2、1、0。 [B01 断言](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/apitest/worklist_cases.py#L120-L141)
- **B02 浏览器复验**　Chromium 用例从学生的未交待办进入作业，交卷后该条目消失，教师可从待批阅列表打开答卷。学生提交订正后，教师从待批复入口直达对应题目。教师退回时，学生在错题本看到「首次退回」。重交并获确认后，状态更新为「订正通过」。 [交卷与待批阅入口](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/apitest/assignment-browser.mjs#L189-L204) · [批复与学生端结果](https://github.com/Hilarious12138/campusclaw-plus/blob/81e56e1f3a6568156f1c23b8dc4811f77a4f5255/apitest/assignment-browser.mjs#L251-L285)

这次人工复核把寻找下一步的操作成本纳入验收。接口复验核对了待办数量，浏览器复验则把交卷、批复和学生查看结果串成了一条可复跑的路径。 [两项复验的运行记录](https://github.com/Hilarious12138/campusclaw-plus/blob/main/docs/reviews/2026-12-08-add-teaching-worklists.md#运行证据)
