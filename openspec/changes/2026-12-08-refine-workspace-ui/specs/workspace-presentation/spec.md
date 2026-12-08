## ADDED Requirements

### Requirement: A consistent and responsive workspace

登录和教学空间 SHALL 共享工作台的配色、间距及焦点样式。用户 SHALL 能按既有角色路径操作，并从文字与界面层级辨认状态、讲义出处和订正记录。

#### Scenario: V01 View desktop and narrow login and workspace

- **GIVEN** 服务可用，访问者未登录或持有教师、学生测试账号。
- **WHEN** 在 320、768 或 1280 像素窗口访问与操作页面。
- **THEN** 登录控件与角色导航可访问，页面无横向溢出，焦点清晰。

#### Scenario: V02 Follow the existing assignment flow

- **GIVEN** 教师和学生已登录隔离测试班级。
- **WHEN** 发布作业、提交、批阅、查看提示、退回并完成第二轮订正。
- **THEN** 发布结果、讲义依据、退回意见、当前轮次和确认状态可查看。

#### Scenario: V03 Keep service feedback visible

- **GIVEN** 浏览器分别收到正常、空或失败服务状态。
- **WHEN** 打开首页并通过键盘触发重新检查。
- **THEN** 既有状态反馈和重试仍可访问。
