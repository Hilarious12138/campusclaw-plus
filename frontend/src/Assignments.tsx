import {useEffect,useRef,useState,type FormEvent} from 'react';
import {request} from './api';
import {explainError,PublishedFeedback,ReviewForm,type Assignment,type Detail,type Question,type Submission} from './AssignmentFeedback';

const listPageSize = 20;
const pageQuery = (page:number) => '?offset='+page*listPageSize;
const dateLabel = (date:string) => new Date(date).toLocaleString('zh-CN',{hour12:false});

function Pagination({page,count,busy,change}:{page:number;count:number;busy:boolean;change:(page:number)=>void}) {
  return <div className="assignment-actions">
    {page>0&&<button disabled={busy} onClick={()=>change(page-1)}>上一页</button>}
    {count===listPageSize&&<button disabled={busy} onClick={()=>change(page+1)}>下一页</button>}
  </div>;
}

function DraftForm({busy,save}:{busy:boolean;save:(draft:Omit<Assignment,'published_at'>)=>Promise<boolean>}) {
  const [title,setTitle] = useState('');
  const [due,setDue] = useState('');
  const [questions,setQuestions] = useState<Question[]>([{prompt:'',rubric:''}]);
  const id = useRef('');
  function field(i:number,key:keyof Question,value:string) {
    id.current = '';
    setQuestions(items=>items.map((item,index)=>index===i?{...item,[key]:value}:item));
  }
  async function submit(e:FormEvent) {
    e.preventDefault();
    if (!id.current) id.current = Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
    await save({id:id.current,title,due_at:new Date(due).toISOString(),questions});
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>新建作业草稿</legend>
      <label>作业名称<input required maxLength={100} value={title} onChange={e=>{id.current='';setTitle(e.target.value);}}/></label>
      <label>截止时间（本机时间）<input type="datetime-local" required value={due} onChange={e=>{id.current='';setDue(e.target.value);}}/></label>
      {questions.map((q,i)=><div key={i}>
        <label>第 {i+1} 题题干<textarea required maxLength={2000} value={q.prompt} onChange={e=>field(i,'prompt',e.target.value)}/></label>
        <label>第 {i+1} 题评分点<textarea required maxLength={1000} value={q.rubric} onChange={e=>field(i,'rubric',e.target.value)}/></label>
      </div>)}
      <button type="button" disabled={questions.length===10} onClick={()=>{id.current='';setQuestions([...questions,{prompt:'',rubric:''}]);}}>添加一道题</button>
      {questions.length>1&&<button type="button" onClick={()=>{id.current='';setQuestions(questions.slice(0,-1));}}>移除末题</button>}
      <button>保存草稿</button>
    </fieldset>
  </form>;
}

export function Assignments({token,teacher,initialSubmission,countsChanged}:{token:string;teacher:boolean;initialSubmission:string;countsChanged:()=>void}) {
  const [rows,setRows] = useState<Assignment[]>([]);
  const [assignment,setAssignment] = useState<Assignment|null>(null);
  const [submissions,setSubmissions] = useState<Submission[]>([]);
  const [detail,setDetail] = useState<Detail|null>(null);
  const [answers,setAnswers] = useState<string[]>([]);
  const [page,setPage] = useState(0);
  const [submissionPage,setSubmissionPage] = useState(0);
  const [creating,setCreating] = useState(false);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const failedRead = useRef<(()=>Promise<void>)|null>(null);

  async function run(action:()=>Promise<void>, read=false) {
    setBusy(true);
    setError('');
    setNotice('');
    failedRead.current=null;
    try {await action();return true;}
    catch (e) {
      setError(explainError(e));
      if (read) failedRead.current=action;
      return false;
    } finally {setBusy(false);}
  }
  async function loadList(p=0) {
    const list = await request<Assignment[]>(token,'/api/assignments'+pageQuery(p));
    setRows(list);
    setPage(p);
    setAssignment(null);
    setDetail(null);
    setCreating(false);
  }
  async function loadSubmission(id:string) {
    const value = await request<Detail>(token,'/api/submissions/'+id);
    setAssignment(value.assignment);
    setDetail(value);
  }
  async function openAssignment(value:Assignment,p=0) {
    const list = await request<Submission[]>(token,'/api/assignments/'+value.id+'/submissions'+pageQuery(p));
    setAssignment(value);
    setCreating(false);
    setDetail(null);
    setSubmissions(list);
    setSubmissionPage(p);
    setAnswers(value.questions.map(()=>''));
    if (!teacher&&list.length) await loadSubmission(list[0].id);
  }
  useEffect(()=>{
    void run(initialSubmission?()=>loadSubmission(initialSubmission):()=>loadList(),true);
  },[token,initialSubmission]);

  async function save(draft:Omit<Assignment,'published_at'>) {
    return run(async()=>{
      const item = await request<Assignment>(token,'/api/assignments','POST',draft);
      await openAssignment(item);
      setNotice('草稿已保存');
    });
  }
  async function publish(item:Assignment) {
    await run(async()=>{
      const value = await request<Assignment>(token,'/api/assignments/'+item.id+'/publish','POST');
      await openAssignment(value);
      setNotice('作业已发布');
    });
  }
  async function submit(e:FormEvent) {
    e.preventDefault();
    if (!assignment) return;
    const id = assignment.id;
    await run(async()=>{
      const result = await request<Submission>(token,'/api/assignments/'+id+'/submissions','POST',{answers});
      await loadSubmission(result.id);
      setNotice('作业已提交');
    });
  }
  const deadlinePassed = assignment ? Date.parse(assignment.due_at)<=Date.now() : false;

  return <section aria-label="班级作业" aria-busy={busy}>
    <h2>班级作业</h2>
    {busy&&<p role="status">正在处理作业…</p>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<div role="alert">{error}{failedRead.current&&<button disabled={busy} onClick={()=>void run(failedRead.current!,true)}>重试</button>}</div>}
    {(assignment||creating)&&<button disabled={busy} onClick={()=>void run(()=>loadList(page),true)}>返回作业列表</button>}
    {creating&&<DraftForm busy={busy} save={save}/>}
    {!assignment&&!creating&&<>
      {teacher&&<button disabled={busy} onClick={()=>{setCreating(true);setError('');}}>新建作业</button>}
      {!busy&&!error&&!rows.length&&<p>暂无可查看的作业</p>}
      {rows.map(item=><article key={item.id}>
        <h3>{item.title}</h3>
        <p>{item.published_at?'已发布':'草稿'} · {item.questions.length} 题 · 截止 {dateLabel(item.due_at)}</p>
        <button disabled={busy} onClick={()=>void run(()=>openAssignment(item),true)}>查看作业「{item.title}」</button>
      </article>)}
      <Pagination page={page} count={rows.length} busy={busy} change={p=>void run(()=>loadList(p),true)}/>
    </>}
    {assignment&&<>
      <h3>{assignment.title}</h3><p>截止 {dateLabel(assignment.due_at)}</p>
      {teacher&&!assignment.published_at&&<button disabled={busy||deadlinePassed} onClick={()=>void publish(assignment)}>发布作业</button>}
      {!detail&&teacher&&<>
        {assignment.questions.map((q,i)=><article key={i}><strong>第 {i+1} 题</strong><pre>{q.prompt}</pre><p><strong>评分点</strong> {q.rubric}</p></article>)}
        {assignment.published_at&&!submissions.length&&<p>本页暂无学生提交</p>}
        {submissions.map(s=><article key={s.id}><strong>{s.student}</strong><p>{s.reviewed_at?'已批阅':'待批阅'} · {dateLabel(s.created_at)}</p><button disabled={busy} onClick={()=>void run(()=>loadSubmission(s.id),true)}>查看 {s.student} 的提交</button></article>)}
        <Pagination page={submissionPage} count={submissions.length} busy={busy} change={p=>void run(()=>openAssignment(assignment,p),true)}/>
      </>}
      {!detail&&!teacher&&(deadlinePassed?<p>已截止，无法提交</p>:<form onSubmit={submit}>
        {assignment.questions.map((q,i)=><article key={i}><strong>第 {i+1} 题</strong><pre>{q.prompt}</pre><label>第 {i+1} 题答案<textarea required maxLength={4000} value={answers[i]||''} onChange={e=>{const value=e.target.value;setAnswers(prev=>prev.map((a,j)=>i===j?value:a));}}/></label></article>)}
        <button disabled={busy}>提交作业</button>
      </form>)}
    </>}
    {detail&&<>
      {teacher&&<button disabled={busy} onClick={()=>void run(()=>openAssignment(detail.assignment,submissionPage),true)}>返回提交列表</button>}
      <p>{teacher?detail.student:'我的提交'} · {dateLabel(detail.created_at)}</p>
      {detail.reviewed_at?<PublishedFeedback key={detail.id} token={token} detail={detail} teacher={teacher} busy={busy}
        onChange={(number,answer)=>void run(async()=>{
          if (teacher) await request(token,'/api/submissions/'+detail.id+'/questions/'+number+'/confirm','POST');
          else await request(token,'/api/submissions/'+detail.id+'/questions/'+number+'/correction','POST',{answer});
          await loadSubmission(detail.id);
          countsChanged();
          setNotice(teacher?'已确认订正':'订正已提交');
        })}/>:teacher?<ReviewForm key={detail.id} token={token} detail={detail} busy={busy}
        onReview={marks=>void run(async()=>{
          await request(token,'/api/submissions/'+detail.id+'/review','POST',{marks});
          await loadSubmission(detail.id);
          setNotice('反馈已发布');
        })}/>:<><p role="status">等待教师批阅</p>{detail.answers.map((answer,i)=><article key={i}><strong>第 {i+1} 题原答案</strong><pre>{answer}</pre></article>)}</>}
    </>}
  </section>;
}
