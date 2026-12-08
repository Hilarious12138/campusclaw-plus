import {useEffect,useRef,useState,type FormEvent} from 'react';
import {request,streamEvents,type User,type Resource,type Material,type Citation} from './api';
import {Assignments,type AssignmentEntry} from './Assignments';
import {TeachingDashboard} from './TeachingDashboard';
import {Mistakes} from './Mistakes';

type Turn={id:string;question:string;answer:string;status:string;skill_name:string;citations:Citation[];tool_calls:{tool_ref:string;status:string}[]};
type Conversation={id:string;agent_id:string;title:string};
const navigation = [
 {key:'dashboard',label:'工作台',icon:'▦'},
 {key:'assignments',label:'班级作业',icon:'▤'},
 {key:'mistakes',label:'错题本',icon:'◴',audience:'student'},
 {key:'knowledge',label:'班级知识库',icon:'▱'},
 {key:'chat',label:'AI学习应用',icon:'✧'},
 {key:'settings',label:'教学配置',icon:'⊙',audience:'teacher'},
 {key:'audit',label:'操作审计',icon:'≡',audience:'teacher'},
] as const;
type WorkspacePage = typeof navigation[number]['key'];
const message=(e:unknown)=>e instanceof Error?e.message:'操作未完成，请稍后重试';
export function Workspace(){
 const [aiEnabled,setAIEnabled]=useState(false),[hintEnabled,setHintEnabled]=useState(false),[token,setToken]=useState(''),[user,setUser]=useState<User|null>(null),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [tab,setTab]=useState<WorkspacePage>('dashboard');
 const [commentsEnabled,setCommentsEnabled]=useState(false);
 const [entry,setEntry]=useState<AssignmentEntry|null>(null);
 const [mistakeStatus,setMistakeStatus]=useState('');
 const [pending,setPending]=useState<number|null>(null),[refreshCount,setRefreshCount]=useState(0);
 const content=useRef<HTMLDivElement>(null);
 function navigate(page:WorkspacePage,target:AssignmentEntry|null=null){
  setEntry(target);setTab(page);window.scrollTo({top:0});
 }
 useEffect(()=>{if(user)content.current?.focus({preventScroll:true});},[tab,user]);
 useEffect(()=>{
  let current=true;
  if(user?.role!=='student')setPending(null);
  else if(tab!=='dashboard')request<{pending:number}>(token,'/api/mistakes?limit=1').then(v=>{if(current)setPending(v.pending)}).catch(()=>{if(current)setPending(null)});
  return()=>{current=false};
 },[user,token,tab,refreshCount]);
 useEffect(()=>{const expired=()=>{setToken('');setUser(null);setError('登录已失效，请重新登录')};window.addEventListener('auth-expired',expired);return()=>window.removeEventListener('auth-expired',expired)},[]);
 async function login(e:FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{
   const v=await request<{access_token:string;user:User;features:{ai_enabled:boolean;correction_hint_enabled?:boolean;assignment_comments_enabled?:boolean}}>('','/api/auth/login','POST',{username,password});
   navigate('dashboard');setMistakeStatus('');setToken(v.access_token);setUser(v.user);
   setAIEnabled(v.features.ai_enabled);setHintEnabled(Boolean(v.features.correction_hint_enabled));
   setCommentsEnabled(Boolean(v.features.assignment_comments_enabled));setPassword('');
  }catch(e){setError(message(e));}finally{setBusy(false)}
 }
 async function logout(){setBusy(true);try{await request(token,'/api/auth/logout','POST',{});setToken('');setUser(null);setError('')}catch(e){setError(message(e))}finally{setBusy(false)}}
 if(!user)return <div className="login-layout">
  <div className="login-intro">
   <div className="login-intro-copy">
    <h2>教学与学习<br/>工作台</h2>
    <p>查看班级作业和讲义，跟进批阅与每一轮订正。</p>
   </div>
   <div className="login-pattern" aria-hidden="true"><i/><i/><i/></div>
  </div>
  <section className="login-card" aria-label="账号登录">
   <div className="login-content">
    <h2>登录教学空间</h2>
    <p>使用教师或学生账号登录。</p>
    <form onSubmit={login}>
     <label>账号<input required maxLength={100} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)}/></label>
     <label>密码<input required type="password" maxLength={1024} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
     <button disabled={busy}>{busy?'正在登录…':'登录'}</button>
    </form>
    {error&&<p role="alert">{error}</p>}
   </div>
  </section>
 </div>;

 const teacher=user.role==='teacher';
 const items=navigation.filter(item=>!('audience' in item)||item.audience===user.role);
 return <div className="workspace">
  <aside className="workspace-sidebar">
   <p className="sidebar-title">教学空间</p>
   <nav aria-label="教学功能">
    {items.map(({key,label,icon})=><button key={key} aria-current={tab===key?'page':undefined}
     onClick={()=>navigate(key)}>
     <span className="nav-icon" aria-hidden="true">{icon}</span>
     <span>{label}</span>
     {key==='mistakes'&&pending!==null&&pending>0&&<span className="nav-count" aria-label={'待订正 '+pending+' 题'}>{pending}</span>}
    </button>)}
   </nav>
   <div className="account">
    <div className="account-identity">
     <span className="account-avatar" aria-hidden="true">{teacher?'师':'学'}</span>
     <div><strong>{user.username}</strong><span>{teacher?'教师':'学生'}</span></div>
    </div>
    <div className="account-actions">
     <button className="button-quiet" disabled={busy} onClick={logout}>退出登录</button>
     <a href="/swagger/" target="_blank" rel="noreferrer">接口文档 ↗</a>
    </div>
   </div>
  </aside>
  <div className="workspace-content" ref={content} tabIndex={-1}>
   {error&&<p role="alert">{error}</p>}
   {tab==='dashboard'&&<TeachingDashboard token={token} teacher={teacher}
    onAssignments={()=>navigate('assignments')} onMistakes={(status='')=>{setMistakeStatus(status);navigate('mistakes');}}
    onPendingChange={setPending}
    onOpen={(item,confirm=false)=>navigate('assignments',{kind:'work-item',item,confirm})}/>}
   {tab==='knowledge'&&<Knowledge token={token} aiEnabled={aiEnabled} teacher={teacher}/>}
   {tab==='assignments'&&<Assignments token={token} teacher={teacher} commentsEnabled={commentsEnabled}
    entry={entry} onReturn={()=>navigate(entry?.kind==='correction'?'mistakes':'dashboard')}
    countsChanged={()=>setRefreshCount(n=>n+1)}/>}
   {tab==='mistakes'&&!teacher&&<Mistakes token={token} hintEnabled={hintEnabled}
    status={mistakeStatus} onStatusChange={setMistakeStatus}
    openCorrection={(submissionID,question)=>navigate('assignments',{kind:'correction',submissionID,question})}/>}
   {tab==='chat'&&(aiEnabled?<Chat token={token}/>:<section><h2>AI学习应用</h2><p className="empty-state">AI问答暂未启用，请先使用知识库检索。</p></section>)}
   {tab==='settings'&&<Settings token={token}/>}
   {tab==='audit'&&<Audit token={token}/>}
  </div>
 </div>
}
function Sources({citations,token}:{citations:Citation[];token:string}){
 const [opened,setOpened]=useState('');
 return <>{citations.length>0&&<details><summary>引用出处（{citations.length}）</summary>{citations.map((c,i)=><article key={c.chunk_id}><strong>[{i+1}] {c.material_title}</strong><p>切片{c.chunk_index} · [{c.start_char}, {c.end_char})</p><pre>{c.excerpt}</pre><button onClick={()=>{request<{title:string;content:string}>(token,'/api/materials/'+c.material_id+'/file').then(v=>setOpened(v.content)).catch(e=>setOpened(message(e)))}}>打开材料</button></article>)}</details>}{opened&&<div role="region" aria-label="材料正文"><button onClick={()=>setOpened('')}>关闭正文</button><pre>{opened}</pre></div>}</>
}
function Knowledge({token,teacher,aiEnabled}:{token:string;teacher:boolean;aiEnabled:boolean}){
 const [materials,setMaterials]=useState<Material[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[uploading,setUploading]=useState(false),[file,setFile]=useState<File|null>(null),[query,setQuery]=useState(''),[mode,setMode]=useState(aiEnabled?'hybrid':'keyword'),[hits,setHits]=useState<Citation[]>([]),[result,setResult]=useState('');
 async function refresh(){try{setMaterials(await request<Material[]>(token,'/api/materials'));setError('')}catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[token]);
 const pending=materials.some(m=>m.status==='pending'||m.status==='running');
 useEffect(()=>{if(!pending)return;const timer=setInterval(()=>void refresh(),2000);return()=>clearInterval(timer)},[pending,token]);
 async function upload(e:FormEvent){e.preventDefault();if(!file)return;setUploading(true);setError('');try{if(file.size>2*1024*1024)throw new Error('文件不得超过2MiB');const form=new FormData();form.append('file',file);await request(token,'/api/materials','POST',form,{'Idempotency-Key':crypto.randomUUID()});setFile(null);await refresh()}catch(e){setError(message(e))}finally{setUploading(false)}}
 async function search(e:FormEvent){e.preventDefault();setLoading(true);try{const v=await request<{hits:Citation[];message:string}>(token,'/api/retrieval/search','POST',{query,mode});setHits(v.hits);setResult(v.message||'找到以下相关片段');setError('')}catch(e){setError(message(e))}finally{setLoading(false)}}
 const labels:Record<string,string>={pending:'待处理',running:'执行中',succeeded:'已完成',failed:'已失败'};
 return <section className="knowledge">
  <div className="section-heading"><h2>班级知识库</h2><button className="button-quiet" onClick={()=>void refresh()}>刷新列表</button></div>
  <form className="search-panel" onSubmit={search}>
   <label>检索本班资料<input required maxLength={1000} value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <label>检索模式<select aria-label="检索模式" value={mode} onChange={e=>setMode(e.target.value)}>
    <option value="hybrid" disabled={!aiEnabled}>混合检索</option><option value="keyword">关键字检索</option><option value="vector" disabled={!aiEnabled}>语义检索</option>
   </select></label>
   <button disabled={loading}>检索</button>
  </form>
  <p role="status">{result}</p><Sources citations={hits} token={token}/>
  {teacher&&<form className="upload-panel" onSubmit={upload}>
   <label>上传教学材料（txt/md，最多2MiB）<input type="file" accept=".txt,.md" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
   <button disabled={!file||uploading}>{uploading?'正在接收…':'上传并处理'}</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
  {loading&&<p role="status">正在加载材料…</p>}
  {!loading&&!materials.length&&<p className="empty-state">本班暂无材料</p>}
  <div className="cards">{materials.map(m=><article key={m.id}>
   <h3>{m.title}</h3><p className="status-chip" data-state={m.status} role="status">{labels[m.status]||m.status}</p>
  </article>)}</div>
 </section>
}
function Chat({token}:{token:string}){
 const [agents,setAgents]=useState<Resource[]>([]),[agent,setAgent]=useState(''),[convs,setConvs]=useState<Conversation[]>([]),[selected,setSelected]=useState(''),[turns,setTurns]=useState<Turn[]>([]),[question,setQuestion]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(){const [as,cs]=await Promise.all([request<Resource[]>(token,'/api/agents'),request<Conversation[]>(token,'/api/conversations')]);setAgents(as);setConvs(cs);setAgent(v=>v||as[0]?.id||'')}
 useEffect(()=>{setBusy(true);refresh().catch(e=>setError(message(e))).finally(()=>setBusy(false))},[token]);
 async function open(id:string){try{const v=await request<{turns:Turn[]}>(token,'/api/conversations/'+id);setSelected(id);setTurns(v.turns);setError('')}catch(e){setError(message(e))}}
 async function create(){setBusy(true);try{const v=await request<Conversation>(token,'/api/conversations','POST',{agent_id:agent});setSelected(v.id);setTurns([]);await refresh()}catch(e){setError(message(e))}finally{setBusy(false)}}
 async function send(e:FormEvent){e.preventDefault();if(!selected||busy)return;setBusy(true);setError('');const content=question;setQuestion('');const temp:Turn={id:'streaming',question:content,answer:'',status:'running',skill_name:'',citations:[],tool_calls:[]};setTurns(v=>[...v,temp]);
  try{const response=await fetch('/api/conversations/'+selected+'/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({content})});if(response.status===401)window.dispatchEvent(new Event('auth-expired'));await streamEvents(response,(kind,v)=>{if(kind==='meta'){temp.skill_name=String(v.skill_name||'');temp.citations=(v.citations||[]) as Citation[];temp.tool_calls=(v.tool_calls||[]) as Turn['tool_calls'];}if(kind==='delta')temp.answer+=String(v.text||'');if(kind==='done')temp.status='succeeded';setTurns(rows=>[...rows.slice(0,-1),{...temp}])});await open(selected);await refresh()}catch(e){setError(message(e));temp.status='failed';setTurns(rows=>[...rows.slice(0,-1),{...temp}])}finally{setBusy(false)}}
 return <section className="chat-workspace">
  <div className="section-heading"><h2>AI学习应用</h2></div>
  {busy&&!agents.length&&<p role="status">正在加载应用…</p>}
  {!busy&&!agents.length&&<p className="empty-state">暂无可用应用</p>}
  {error&&<p role="alert">{error}</p>}
  <div className="conversation-layout">
   <div className="chat-controls">
    <label>选择应用<select aria-label="选择应用" value={agent} onChange={e=>setAgent(e.target.value)}>
     {agents.map(a=><option key={a.id} value={a.id}>{String(a.body.name)}</option>)}
    </select></label>
    <button disabled={!agent||busy} onClick={()=>void create()}>新建会话</button>
    {convs.length>0&&<aside aria-label="我的会话"><h3>我的会话</h3>{convs.map(c=>
     <button key={c.id} disabled={busy} aria-pressed={c.id===selected} onClick={()=>void open(c.id)}>{c.title}</button>)}
    </aside>}
   </div>
   <div className="chat-thread">
    {!selected&&<p className="empty-state">选择应用并新建会话</p>}
    {turns.map(t=><article className="chat-turn" key={t.id}>
     <div className="chat-question"><h3>我</h3><p>{t.question}</p></div>
     <div className="chat-answer">
      <header><h3>{t.skill_name||'学习助手'}</h3><p className="status-chip" data-state={t.status} role="status">
       {t.status==='running'?'正在回答…':t.status==='failed'?'回答未完成':'已完成'}
      </p></header>
      <pre>{t.answer}</pre>
      {t.tool_calls.map((call,i)=><p key={i}>{call.tool_ref} · {call.status}</p>)}
      <Sources citations={t.citations} token={token}/>
     </div>
    </article>)}
    {selected&&<form className="chat-composer" onSubmit={send}>
     <label>你的问题<textarea required minLength={2} maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)}/></label>
     <button disabled={busy}>{busy?'正在回答…':'发送问题'}</button>
    </form>}
   </div>
  </div>
 </section>
}
function Settings({token}:{token:string}){
 const [agents,setAgents]=useState<Resource[]>([]),[skills,setSkills]=useState<Resource[]>([]),[materials,setMaterials]=useState<Material[]>([]),[selected,setSelected]=useState(''),[name,setName]=useState(''),[prompt,setPrompt]=useState(''),[mode,setMode]=useState('knowledge'),[boundSkills,setBoundSkills]=useState<string[]>([]),[boundMaterials,setBoundMaterials]=useState<string[]>([]),[skillID,setSkillID]=useState(''),[skillName,setSkillName]=useState(''),[instructions,setInstructions]=useState(''),[conditions,setConditions]=useState(''),[tools,setTools]=useState('knowledge_search'),[enabled,setEnabled]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState<Record<string,unknown>|null>(null),[templates,setTemplates]=useState<Resource[]>([]),[templateName,setTemplateName]=useState(''),[templateText,setTemplateText]=useState('');
 async function load(){const [a,s,m,p]=await Promise.all([request<Resource[]>(token,'/api/agents'),request<Resource[]>(token,'/api/skills'),request<Material[]>(token,'/api/materials'),request<Resource[]>(token,'/api/prompts')]);setAgents(a);setSkills(s);setMaterials(m);setTemplates(p)}
 useEffect(()=>{setBusy(true);load().catch(e=>setError(message(e))).finally(()=>setBusy(false))},[token]);
 function editAgent(id:string){setSelected(id);const v=agents.find(v=>v.id===id)?.body||{};setName(String(v.name||''));setPrompt(String(v.prompt||''));setMode(String(v.mode||'knowledge'));setBoundSkills((v.skill_ids||[]) as string[]);setBoundMaterials((v.material_ids||[]) as string[])}
 function editSkill(id:string){setSkillID(id);const v=skills.find(v=>v.id===id)?.body||{};setSkillName(String(v.name||''));setInstructions(String(v.instructions||''));setConditions(((v.conditions||[]) as string[]).join(','));setTools(((v.tools||[]) as string[]).join(','));setEnabled(v.enabled!==false)}
 async function act(fn:()=>Promise<unknown>){setBusy(true);setError('');setNotice('');try{await fn();await load();setNotice('已保存到本班配置')}catch(e){setError(message(e))}finally{setBusy(false)}}
 function toggle(ids:string[],id:string){return ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]}
 async function saveAgent(e:FormEvent){e.preventDefault();await act(()=>request(token,'/api/agents'+(selected?'/'+selected:''),selected?'PUT':'POST',{name,prompt,mode,skill_ids:boundSkills,material_ids:boundMaterials,enabled:true},selected?{'If-Match':String(agents.find(v=>v.id===selected)?.revision)}:{}))}
 async function saveSkill(e:FormEvent){e.preventDefault();await act(()=>request(token,'/api/skills'+(skillID?'/'+skillID:''),skillID?'PUT':'POST',{name:skillName,instructions,conditions:conditions.split(',').map(v=>v.trim()).filter(Boolean),tools:tools.split(',').map(v=>v.trim()).filter(Boolean),enabled},skillID?{'If-Match':String(skills.find(v=>v.id===skillID)?.revision)}:{}))}
 return <section><h2>教学配置</h2>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<details open><summary>AI应用与提示词</summary><label>编辑应用<select aria-label="编辑应用" value={selected} onChange={e=>editAgent(e.target.value)}><option value="">新建应用</option>{agents.map(a=><option key={a.id} value={a.id}>{String(a.body.name)} · v{a.revision}</option>)}</select></label><form onSubmit={saveAgent}><label>应用名称<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>角色提示词<textarea required maxLength={32000} value={prompt} onChange={e=>setPrompt(e.target.value)}/></label><label>无资料时的行为<select value={mode} onChange={e=>setMode(e.target.value)}><option value="knowledge">明确返回未找到</option><option value="guidance">允许一般学习引导，不虚构引用</option></select></label><fieldset><legend>绑定技能</legend>{skills.map(s=><label className="check" key={s.id}><input type="checkbox" checked={boundSkills.includes(s.id)} onChange={()=>setBoundSkills(toggle(boundSkills,s.id))}/>{String(s.body.name)}</label>)}</fieldset><fieldset><legend>绑定本班材料</legend>{materials.map(m=><label className="check" key={m.id}><input type="checkbox" checked={boundMaterials.includes(m.id)} onChange={()=>setBoundMaterials(toggle(boundMaterials,m.id))}/>{m.title}</label>)}{!materials.length&&<p>请先上传本班材料</p>}</fieldset><button disabled={busy}>保存应用</button></form></details>
 <details><summary>提示词模板库</summary>{templates.map(t=><article key={t.id}><strong>{String(t.body.name)} · v{t.revision}</strong><pre>{String(t.body.content)}</pre><button onClick={()=>{setPrompt(String(t.body.content));setNotice('模板内容已填入应用编辑区，请保存应用后生效')}}>应用到编辑区</button></article>)}{!templates.length&&<p>暂无自定义模板</p>}<form onSubmit={e=>{e.preventDefault();void act(()=>request(token,'/api/prompts','POST',{name:templateName,content:templateText}))}}><label>模板名称<input required value={templateName} onChange={e=>setTemplateName(e.target.value)}/></label><label>模板内容<textarea required maxLength={32000} value={templateText} onChange={e=>setTemplateText(e.target.value)}/></label><button disabled={busy}>保存模板</button></form></details>
 <details><summary>Skill技能与导入</summary><label>编辑技能<select aria-label="编辑技能" value={skillID} onChange={e=>editSkill(e.target.value)}><option value="">新建技能</option>{skills.map(s=><option key={s.id} value={s.id}>{String(s.body.name)} · v{s.revision}</option>)}</select></label><form onSubmit={saveSkill}><label>技能名称<input required maxLength={100} value={skillName} onChange={e=>setSkillName(e.target.value)}/></label><label>适用关键词（逗号分隔）<input value={conditions} onChange={e=>setConditions(e.target.value)}/></label><label>技能正文<textarea required maxLength={32000} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label><label>工具（逗号分隔，最多2个）<input value={tools} onChange={e=>setTools(e.target.value)}/></label><label className="check"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>启用技能</label><button disabled={busy}>保存技能</button></form><label>导入技能文本（md/txt，最多64KiB）<input type="file" accept=".md,.txt" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const form=new FormData();form.append('file',file);const v=await request<{preview:Record<string,unknown>}>(token,'/api/skills/import','POST',form);setPreview(v.preview);setError('')}catch(e){setError(message(e))}}}/></label><p>格式：空行前填写名称、适用条件、工具、启用；空行后填写正文。导入后需要确认。</p>{preview&&<article><h3>待确认技能：{String(preview.name)}</h3><pre>{String(preview.instructions)}</pre>{Boolean(preview.material_hint)&&<p>原技能资料提示：{String(preview.material_hint)}。请在应用中另行选择本班材料。</p>}<button disabled={busy} onClick={()=>void act(async()=>{await request(token,'/api/skills','POST',{...preview,enabled:true});setPreview(null)})}>确认创建并启用</button></article>}</details><MCPSettings token={token}/></section>
}
function MCPSettings({token}:{token:string}){
 const [servers,setServers]=useState<{id:string;name:string;base_url:string;connected:boolean;tools:{name:string;description:string}[]}[]>([]),[name,setName]=useState('campus-tools'),[url,setURL]=useState('http://mcp-demo:8090'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>setServers(await request(token,'/api/mcp/servers'));
 useEffect(()=>{setBusy(true);load().catch(e=>setError(message(e))).finally(()=>setBusy(false))},[token]);
 async function action(fn:()=>Promise<unknown>){setBusy(true);try{await fn();await load();setError('')}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <details><summary>MCP工具接入</summary><form onSubmit={e=>{e.preventDefault();void action(()=>request(token,'/api/mcp/servers','POST',{name,base_url:url}))}}><label>服务器名称<input required value={name} onChange={e=>setName(e.target.value)}/></label><label>服务器地址<input required value={url} onChange={e=>setURL(e.target.value)}/></label><button disabled={busy}>登记服务器</button></form>{servers.map(s=><article key={s.id}><h3>{s.name} · {s.connected?'已连接':'未连接'}</h3><p>{s.base_url}</p><button disabled={busy} onClick={()=>void action(()=>request(token,'/api/mcp/servers/'+s.id+'/connect','POST',{}))}>连接并发现工具</button><button disabled={busy} onClick={()=>void action(()=>request(token,'/api/mcp/servers/'+s.id+'/disconnect','POST',{}))}>断开</button>{s.tools.map(t=><p key={t.name}><strong>{t.name}@{s.name}</strong>：{t.description}</p>)}</article>)}{error&&<p role="alert">{error}</p>}</details>
}
function Audit({token}:{token:string}){
 const [rows,setRows]=useState<Record<string,unknown>[]>([]),[actor,setActor]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function load(){setLoading(true);try{const q=new URLSearchParams({limit:'100'});if(actor)q.set('actor_id',actor);if(status)q.set('status',status);setRows(await request(token,'/api/audit-events?'+q));setError('')}catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void load()},[token]);
 return <section><h2>本班操作审计</h2><form onSubmit={e=>{e.preventDefault();void load()}}><label>操作人ID<input value={actor} onChange={e=>setActor(e.target.value)}/></label><label>响应状态<select aria-label="响应状态" value={status} onChange={e=>setStatus(e.target.value)}><option value="">全部</option>{['200','401','403','404','503'].map(v=><option key={v}>{v}</option>)}</select></label><button disabled={loading}>{loading?'正在查询…':'查询审计'}</button></form>{error&&<p role="alert">{error}</p>}{!loading&&!rows.length&&<p>暂无符合条件的记录</p>}<div className="table-scroll"><table><thead><tr>{['操作人','时间','操作','对象','状态','技能','用量 / 耗时'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={String(r.id)}><td>{String(r.actor_id||'匿名')}</td><td>{String(r.occurred_at)}</td><td>{String(r.operation)}</td><td>{String(r.object_type)} / {String(r.object_id)}</td><td>{String(r.http_status)} · {String(r.outcome)}</td><td>{String(r.skill_id||'—')}</td><td>{String(r.usage||'unknown')} / {String(r.duration_ms)}ms</td></tr>)}</tbody></table></div></section>
}
