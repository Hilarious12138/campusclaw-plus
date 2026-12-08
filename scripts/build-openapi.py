#!/usr/bin/env python3
import json
from pathlib import Path
S={'type':'string'}
def obj(props,required=()):return {'type':'object','properties':props,'required':list(required),'additionalProperties':False}
paths={}
def add(path,method,summary,schema=None,public=False,multipart=False,params=None,accepted=False,data_schema=None):
 p={'summary':summary,'tags':[path.split('/')[2] if path.startswith('/api/') else 'system'],'security':[] if public else [{'BearerAuth':[]}], 'responses':{str(n):{'description':v,'content':{'application/json':{'schema':{'$ref':'#/components/schemas/Envelope'}}}} for n,v in [(202 if accepted else 200,'Accepted' if accepted else 'OK'),(400,'INVALID_ARGUMENT'),(401,'UNAUTHENTICATED'),(403,'FORBIDDEN'),(404,'NOT_FOUND'),(409,'CONFLICT'),(429,'RATE_LIMITED'),(503,'DEPENDENCY_UNAVAILABLE')]}}
 if data_schema is not None:
  response=p['responses']['202' if accepted else '200']
  response['content']['application/json']['schema']=obj({'code':S,'request_id':S,'data':data_schema},['code','request_id','data'])
 pp=[]
 for name in ['id','number']:
  if '{'+name+'}' in path:pp.append({'name':name,'in':'path','required':True,'schema':S if name=='id' else {'type':'integer','minimum':1,'maximum':10}})
 if params:pp+=params
 if pp:p['parameters']=pp
 if schema:p['requestBody']={'required':True,'content':{'multipart/form-data' if multipart else 'application/json':{'schema':schema}}}
 if path.endswith('/messages'):
  p['responses']['200']={'description':'SSE meta / delta / done；失败error，未出现done不算完成','content':{'text/event-stream':{'schema':S}}}
 paths.setdefault(path,{})[method.lower()]=p
add('/health','GET','依赖就绪',public=True);add('/live','GET','进程存活',public=True)
add('/api/auth/login','POST','账号密码登录',obj({'username':S,'password':{'type':'string','format':'password'}},['username','password']),public=True)
add('/api/auth/logout','POST','撤销当前访问令牌');add('/api/me','GET','当前用户与认证班级')
for kind in ['agents','skills','prompts']:
 fields={'name':S}
 if kind=='agents':fields.update(prompt=S,mode={'type':'string','enum':['knowledge','guidance']},skill_ids={'type':'array','items':S},material_ids={'type':'array','items':S},enabled={'type':'boolean'})
 if kind=='skills':fields.update(instructions=S,material_hint=S,conditions={'type':'array','items':S},tools={'type':'array','items':S,'maxItems':2},enabled={'type':'boolean'})
 if kind=='prompts':fields['content']=S
 add('/api/'+kind,'GET','本班列表');add('/api/'+kind,'POST','教师创建，原子审计',obj(fields,['name']))
 add('/api/'+kind+'/{id}','GET','本班详情');add('/api/'+kind+'/{id}','PUT','教师更新，If-Match为当前revision',obj(fields,['name']),params=[{'name':'If-Match','in':'header','required':True,'schema':{'type':'integer','minimum':1}}]);add('/api/'+kind+'/{id}','DELETE','教师删除')
file=obj({'file':{'type':'string','format':'binary'}},['file'])
add('/api/skills/import','POST','教师预览技能文本，确认后通过创建技能接口生效',file,multipart=True)
add('/api/materials','GET','本班材料列表',params=[{'name':x,'in':'query','schema':{'type':'integer','minimum':0 if x=='offset' else 1,'maximum':100000 if x=='offset' else 100}} for x in ['limit','offset']])
add('/api/materials','POST','教师接收txt/md≤2MiB并创建可靠任务',file,multipart=True,accepted=True,params=[{'name':'Idempotency-Key','in':'header','required':True,'schema':{'type':'string','minLength':1,'maxLength':128}}])
for path,summary in [('/api/materials/{id}','材料详情'),('/api/materials/{id}/file','鉴权读取材料正文'),('/api/tasks/{id}','只读任务状态'),('/api/retrieval/chunks/{id}','鉴权回查切片')]:add(path,'GET',summary)
add('/api/retrieval/search','POST','本班可溯源检索',obj({'query':{'type':'string','minLength':1,'maxLength':1000},'mode':{'type':'string','enum':['keyword','vector','hybrid'],'default':'hybrid'}},['query']))
add('/api/conversations','GET','本人会话');add('/api/conversations','POST','新建本人会话',obj({'agent_id':S},['agent_id']));add('/api/conversations/{id}','GET','本人会话和消息');add('/api/conversations/{id}/messages','POST','检索与技能/工具后流式回答',obj({'content':{'type':'string','minLength':2,'maxLength':2000}},['content']))
add('/api/mcp/servers','GET','教师查询本班MCP服务器');add('/api/mcp/servers','POST','教师登记白名单MCP地址；不接收密钥',obj({'name':S,'base_url':S},['name','base_url']))
for op in ['connect','disconnect']:add('/api/mcp/servers/{id}/'+op,'POST','教师'+('连接并发现工具' if op=='connect' else '断开并清缓存'))
add('/api/mcp/servers/{id}/tools','GET','教师查询已发现工具')
add('/api/audit-events','GET','教师查询本班操作审计',params=[{'name':k,'in':'query','schema':S} for k in ['actor_id','operation','status','from','until','limit','offset']])
paging=[{'name':k,'in':'query','schema':{'type':'integer','minimum':lower,'maximum':upper}} for k,lower,upper in [('limit',1,100),('offset',0,100000)]]
question=obj({
 'prompt': S,
 'rubric': {**S,'description':'手动批改必填。数学自动批改可省略。'},
 'grading_mode': {'type':'string','enum':['manual','math_exact'],'default':'manual'},
 'expected_answer': {**S,'maxLength':64,'description':'数学自动批改必填。支持整数、小数、分数或 x=3 等单变量答案。仅教师可读。'},
},['prompt'])
mark=obj({'score':{'type':'integer','minimum':0,'maximum':100},'comment':S,'needs_correction':{'type':'boolean'},'reason':S,'chunk_id':S},['score','comment'])
add('/api/assignments','GET','本班作业，学生只看已发布',params=paging)
count={'type':'integer','minimum':0}
work_item=obj({
 'assignment_id':S,'title':S,'due_at':{'type':'string','format':'date-time'},'submission_id':S,'student':S,
 'question_count':{**count,'description':'该条待办中尚待人工批阅、批复或提交的题数。待批阅已扣除系统已判分的题。'},
 'correction_count':{**count,'description':'待批复队列的旧版题数字段。'},
},['assignment_id','title','due_at','question_count'])
worklist_fields={}
for queue in ['to_review','to_confirm','to_submit']:
 worklist_fields[queue]={'type':'array','items':work_item}
 worklist_fields[queue+'_total']={**count,'description':'符合当前身份条件的总份数，不受分页限制。'}
 worklist_fields[queue+'_question_total']={**count,'description':'符合当前身份条件的全部待办题数，不受分页限制。'}
add('/api/assignments/worklist','GET','师生待办。教师查看本班待批阅与待批复答卷，学生查看本人尚未提交的开放作业',params=paging,data_schema=obj(worklist_fields,worklist_fields))
add('/api/assignments','POST','教师创建草稿，客户端随机 id 用于幂等',obj({'id':S,'title':S,'due_at':{'type':'string','format':'date-time'},'questions':{'type':'array','items':question,'minItems':1,'maxItems':10}},['id','title','due_at','questions']))
add('/api/assignments/{id}','GET','本班作业详情，学生响应省略 expected_answer')
add('/api/assignments/{id}/publish','POST','教师发布草稿')
add('/api/assignments/{id}/submissions','GET','教师看本班提交，学生看本人',params=paging)
add('/api/assignments/{id}/submissions','POST','学生提交原答案。全部可自动判定时同步发布反馈，相同内容安全重放',obj({'answers':{'type':'array','items':S,'minItems':1,'maxItems':10}},['answers']))
comments={'type':'array','items':{'type':'string','minLength':1,'maxLength':300},'minItems':1,'maxItems':10,'description':'按题序排列，每题一条'}
add('/api/submissions/{id}','GET','原答案与已发布反馈。教师可查看待批阅答卷的 suggested_marks。已发布教师评语在 teacher_comment，comment_revision 为当前发布版本')
add('/api/submissions/{id}/comment-draft','POST','教师用已配置的对话模型生成逐题评语草稿，无请求体。data.comments 为逐题文本，草稿只返回给当前教师')
add('/api/submissions/{id}/comments','POST','教师为已批阅答卷发布评语。使用 data.revision 返回最新版本，版本冲突返回 409',obj({'revision':{'type':'integer','minimum':0},'comments':comments},['revision','comments']))
add('/api/submissions/{id}/review','POST','教师按题序发布整份反馈，系统判分以服务端保存的结果为准',obj({'marks':{'type':'array','items':mark,'minItems':1,'maxItems':10},'teacher_comments':comments},['marks']))
round_number={'type':'integer','minimum':1,'maximum':10,'default':1}
add('/api/submissions/{id}/questions/{number}/correction','POST','学生提交本人当前轮次的订正，outcome 为 passed、returned 或 pending_review',obj({'answer':S,'round':round_number},['answer']))
add('/api/submissions/{id}/questions/{number}/confirm','POST','本班教师确认当前轮次',obj({'round':round_number},['round']))
paths['/api/submissions/{id}/questions/{number}/confirm']['post']['requestBody']['required']=False
add('/api/submissions/{id}/questions/{number}/return','POST','本班教师按轮次退回订正',obj({'round':round_number,'reason':{'type':'string','minLength':1,'maxLength':300}},['round','reason']))
add('/api/submissions/{id}/questions/{number}/hint','POST','学生为本人待订正题生成一次带讲义依据的提示，无请求体')
mistake_counts={key:count for key in ['all','pending','submitted','returned_once','returned_again','confirmed']}
mistake_page=obj({
 'items':{'type':'array','items':{'type':'object'}},
 'pending':{**count,'description':'学生本人全局待订正题数，包含首次待订正及退回待重做。'},
 'counts':{**obj(mistake_counts,mistake_counts),'description':'六个标签在当前作业和错因条件下的题数，不受状态及分页限制。'},
},['items','pending','counts'])
add('/api/mistakes','GET','学生本人错题本与分类计数。returned_once、returned_again 可区分当前退回次数',params=paging+[{'name':k,'in':'query','schema':v} for k,v in [('assignment_id',S),('reason',S),('status',{'type':'string','enum':['pending','submitted','returned','returned_once','returned_again','confirmed']})]],data_schema=mistake_page)
paths['/api/materials']['post']['responses']['409']['description']='IDEMPOTENCY_CONFLICT'
paths['/api/materials']['post']['responses']['429']['description']='TASK_CAPACITY_EXCEEDED'
spec={'openapi':'3.0.3','info':{'title':'CampusClaw Plus API','version':'0.1.0','description':'同源/api；Bearer仅内存，班级来自认证身份。跨班与不存在统一404。'},'servers':[{'url':'/'}],'paths':paths,'components':{'securitySchemes':{'BearerAuth':{'type':'http','scheme':'bearer','bearerFormat':'JWT'}},'schemas':{'Envelope':obj({'code':S,'request_id':S,'data':{},'error':obj({'message':S})},['code','request_id'])}}}
root=Path(__file__).resolve().parents[1]
(root/'frontend/public').mkdir(exist_ok=True);(root/'frontend/public/openapi.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2)+'\n')
