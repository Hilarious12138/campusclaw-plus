## 1. 安全与转换骨架（先执行）

- [x] 1.1 用户批准范围，固定Plus/GD SHA并导出隔离源码快照；verify：R1/S01，GD现有工作树和卷不变，未提交内容不误纳入。
- [x] 1.2 跑Plus make check基线及GD候选原测试，建立来源/失败清单；verify：原/目标退出码分列，不通过不声称可复用。
- [x] 1.3 建安全测试/审计领域端口与增量迁移骨架；verify：R1/S02，层次、配置、启动/健康与原P0回归通过。
- [x] 1.4 实现check-security入口、依赖/秘密扫描和红绿fixture；verify：R5/S10—S11，真实非零/零与审计源不可达均记录。

## 2. 认证、班级与审计

- [x] 2.1 转换密码/JWT/撤销、限流及独立种子；verify：R2/S03，算法/期限/issuer/audience/存储与哈希检查。
- [x] 2.2 建认证班级上下文、角色与资源授权、统一响应/OpenAPI；verify：R2/S04—S05，匿名/学生/跨班/伪造班级/他人会话均拒绝且无副作用。
- [x] 2.3 建七列审计与教师本班查询，写操作审计同事务；verify：R4/S08—S09，成功与拒绝可查、审计失败不半写。
- [x] 2.4 补SQL/XSS/Bearer跨站三件套；verify：R3/S06—S07，apitest用例常驻，DOM、DB、CORS与实际认证模式共同判定。

## 3. 材料与异步（引用已有独立change）

- [x] 3.1 转换材料授权、2MiB UTF-8 txt/md接收和纯切片算法及其测试；verify：学生403/跨班404/非法输入400，无静态uploads。
- [x] 3.2 按2026-11-04-add-reliable-async-tasks执行队列/任务/worker，材料接202；verify：R6/S12及原三判据，不用旧goroutine冒充可靠队列，不复制两套任务设计。
- [x] 3.3 转换检索、Qdrant适配与索引版本回查；verify：R6/S13，SQL/向量双侧授权、无依据及依赖错误分开，真实嵌入另记。

## 4. AI应用、Skill与MCP

- [ ] 4.1 转换三个应用、模板版本、Skill纯文本导入/确认及会话服务；verify：R7/S14，内存token、请求实际上下文、引用及12题评测，未选技能不发送。
- [x] 4.2 转换自建MCP与发现/绑定/调用/断开，强化出站和服务授权；verify：R7/S15，真实远端调用、跨班/断开拒绝与密钥不返回。
- [ ] 4.3 做SEC-08四步实验并检查副作用/审计；verify：R7/S16，逐步记录实际现象，工具层必须拒绝越权，评分实验单列对应输入和结果。

## 5. 同场景复测与交付

- [ ] 5.1 SEC-01—08按固定三段式基线→修复→复测，修复提交写SEC编号；verify：R8/S18，前后值/提交齐，无旧红不编造，失败不改期望。
- [x] 5.2 扩展apitest、make check、安全门禁和Docker grade/HTML/JSON；verify：R8/S17，三组回归和四步主链路，缺业务/阶段/证据均失败。
- [x] 5.3 生成design列出的固定reports及脱敏入库白名单；verify：含risk-authz、红绿、基线、修复、实验与两份AI/脚本评审；记录真实返工、审核主体与运行环境。
- [x] 5.4 回填八规范、roadmap、README安全入口、迁移部署与回滚；verify：每阶段已实现和未实现清楚，公开资料无课程号/个人展示稿。
- [ ] 5.5 每阶段按实际门禁审核归档/PR合入，最终strict/check/security/grade复验；verify：同提交可追溯，异步change单独真实验收，按实际操作、审核主体与运行环境限定证据范围。

## 验证记录

2026-11-07：717c14c5干净提交的make check退出0，Docker验收22/22。详见docs/verification/secure-platform-result.json和reports脱敏摘要。
