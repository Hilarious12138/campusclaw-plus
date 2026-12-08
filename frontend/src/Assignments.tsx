import {useEffect,useRef,useState,type FormEvent} from 'react';
import {request} from './api';
import {explainError,mathAnswerFormats,PublishedFeedback,QuestionCriteria,ReviewForm,type Assignment,type Detail,type Question,type Submission} from './AssignmentFeedback';
import {PublishedCommentEditor} from './AssignmentCommentEditor';
import {AssignmentWorklist,type WorkItem} from './AssignmentWorklist';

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
  function field(i:number,change:Partial<Question>) {
    id.current = '';
    setQuestions(items=>items.map((item,index)=>index===i?{...item,...change}:item));
  }
  function appendQuestion() {
    id.current = '';
    setQuestions(items=>[...items,{prompt:'',rubric:'',grading_mode:items.at(-1)?.grading_mode}]);
  }
  async function submit(e:FormEvent) {
    e.preventDefault();
    if (!id.current) id.current = Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
    const formatted = questions.map((q):Question=>q.grading_mode==='math_exact'
      ? {prompt:q.prompt,rubric:'',grading_mode:q.grading_mode,expected_answer:q.expected_answer}
      : {prompt:q.prompt,rubric:q.rubric});
    await save({id:id.current,title,due_at:new Date(due).toISOString(),questions:formatted});
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>新建作业草稿</legend>
      <label>作业名称<input required maxLength={100} value={title} onChange={e=>{id.current='';setTitle(e.target.value);}}/></label>
      <label>截止时间（本机时间）<input type="datetime-local" required value={due} onChange={e=>{id.current='';setDue(e.target.value);}}/></label>
      {questions.map((q,i)=><article key={i}>
        <label>第 {i+1} 题题干<textarea required maxLength={2000} value={q.prompt} onChange={e=>field(i,{prompt:e.target.value})}/></label>
        <label><span id={'grading-mode-label-'+i}>第 {i+1} 题批改方式</span>
          <select value={q.grading_mode??'manual'} aria-labelledby={'grading-mode-label-'+i}
          onChange={e=>field(i,{grading_mode:e.target.value==='math_exact'?'math_exact':'manual'})}>
          <option value="manual">手动批改</option>
          <option value="math_exact">数学自动批改</option>
          </select>
        </label>
        {q.grading_mode==='math_exact' ? <>
          <label>第 {i+1} 题标准答案<input required maxLength={64} value={q.expected_answer??''}
            aria-describedby={'expected-answer-format-'+i} onChange={e=>field(i,{expected_answer:e.target.value})}/></label>
          <p className="metadata" id={'expected-answer-format-'+i}>{mathAnswerFormats}</p>
        </> : <label>第 {i+1} 题评分点<textarea required maxLength={1000} value={q.rubric} onChange={e=>field(i,{rubric:e.target.value})}/></label>}
      </article>)}
      <button type="button" disabled={questions.length===10} onClick={appendQuestion}>添加一道题</button>
      {questions.length>1&&<button type="button" onClick={()=>{id.current='';setQuestions(questions.slice(0,-1));}}>移除末题</button>}
      <button>保存草稿</button>
    </fieldset>
  </form>;
}

export type AssignmentEntry =
  | {kind:'work-item';item:WorkItem;confirm:boolean}
  | {kind:'correction';submissionID:string;question:number};

export function Assignments({token,teacher,commentsEnabled,entry,onReturn,countsChanged}:{
  token:string;teacher:boolean;commentsEnabled:boolean;entry:AssignmentEntry|null;
  onReturn:()=>void;countsChanged:()=>void;
}) {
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
  const [worklistPage,setWorklistPage] = useState(0);
  const [focusQuestion,setFocusQuestion] = useState<number|null>(null);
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
    return value;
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
    void run(async()=>{
      if (entry?.kind==='work-item') {
        await readWorkItem(entry.item,entry.confirm);
      } else if (entry?.kind==='correction') {
        await loadSubmission(entry.submissionID);
        setFocusQuestion(entry.question);
      } else {
        await loadList();
      }
    },true);
  },[token,entry]);
  useEffect(()=>{
    if (!detail||focusQuestion===null) return;
    const article = document.getElementById('feedback-'+focusQuestion);
    article?.focus({preventScroll:true});
    article?.scrollIntoView({block:'start'});
    setFocusQuestion(null);
  },[detail,focusQuestion]);

  async function readWorkItem(item:WorkItem,confirm=false) {
    if (item.submission_id) {
      const value = await loadSubmission(item.submission_id);
      setSubmissionPage(0);
      if (confirm) setFocusQuestion(value.feedback.find(f=>f.needs_correction&&f.correction&&!f.confirmed_at)?.number??null);
      return;
    }
    const value = await request<Assignment>(token,'/api/assignments/'+item.assignment_id);
    await openAssignment(value);
  }
  function openWorkItem(item:WorkItem,confirm=false) {
    void run(()=>readWorkItem(item,confirm),true);
  }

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
      if (result.reviewed_at) countsChanged();
      setNotice(result.reviewed_at?'作业已提交，系统判分完成':'作业已提交');
    });
  }
  const deadlinePassed = assignment ? Date.parse(assignment.due_at)<=Date.now() : false;

  return <section className="assignments" aria-label="班级作业" aria-busy={busy}>
    <div className="section-heading">
      <h2>班级作业</h2>
      <div className="assignment-actions">
        {entry&&<button className="button-quiet" onClick={onReturn}>{entry.kind==='correction'?'返回错题本':'返回工作台'}</button>}
        {!assignment&&!creating&&teacher&&<button disabled={busy} onClick={()=>{setCreating(true);setError('');}}>新建作业</button>}
        {(assignment||creating)&&<button className="button-quiet" disabled={busy} onClick={()=>void run(()=>loadList(page),true)}>返回作业列表</button>}
      </div>
    </div>
    {busy&&<p role="status">正在处理作业…</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {error&&<div role="alert">{error}{failedRead.current&&<button disabled={busy} onClick={()=>void run(failedRead.current!,true)}>重试</button>}</div>}
    {creating&&<DraftForm busy={busy} save={save}/>}
    {!assignment&&!creating&&<>
      <AssignmentWorklist token={token} teacher={teacher} page={worklistPage} busy={busy}
        onPage={setWorklistPage} onOpen={openWorkItem}/>
      <h3>全部作业</h3>
      {!busy&&!error&&!rows.length&&<p className="empty-state">暂无可查看的作业</p>}
      <div className="record-list">{rows.map(item=><article className="record-row" key={item.id}>
        <div><h3>{item.title}</h3><p className="metadata">{item.questions.length} 题 · 截止 {dateLabel(item.due_at)}</p></div>
        <div className="assignment-actions">
          <span className="status-chip" data-state={item.published_at?'confirmed':'pending'}>{item.published_at?'已发布':'草稿'}</span>
          <button className="button-quiet" disabled={busy} onClick={()=>void run(()=>openAssignment(item),true)}>查看作业「{item.title}」</button>
        </div>
      </article>)}</div>
      <Pagination page={page} count={rows.length} busy={busy} change={p=>void run(()=>loadList(p),true)}/>
    </>}
    {assignment&&<>
      <div className="assignment-detail-heading">
        <div><h3>{assignment.title}</h3><p className="metadata">截止 {dateLabel(assignment.due_at)}</p></div>
        {teacher&&!assignment.published_at&&<button disabled={busy||deadlinePassed} onClick={()=>void publish(assignment)}>发布作业</button>}
      </div>
      {!detail&&teacher&&<>
        {assignment.questions.map((q,i)=><article key={i}><strong>第 {i+1} 题</strong><pre>{q.prompt}</pre><QuestionCriteria question={q}/></article>)}
        {assignment.published_at&&!submissions.length&&<p>本页暂无学生提交</p>}
        {submissions.map(s=><article key={s.id}><strong>{s.student}</strong><p>{s.reviewed_at?'已批阅':'待批阅'} · {dateLabel(s.created_at)}</p><button disabled={busy} onClick={()=>void run(async()=>{await loadSubmission(s.id);},true)}>查看 {s.student} 的提交</button></article>)}
        <Pagination page={submissionPage} count={submissions.length} busy={busy} change={p=>void run(()=>openAssignment(assignment,p),true)}/>
      </>}
      {!detail&&!teacher&&(deadlinePassed?<p>已截止，无法提交</p>:<form onSubmit={submit}>
        {assignment.questions.map((q,i)=>{
          const auto = q.grading_mode==='math_exact';
          const formatID = 'student-answer-format-'+i;
          return <article key={i}>
            <strong>第 {i+1} 题</strong><pre>{q.prompt}</pre>
            <label>第 {i+1} 题答案<textarea required maxLength={4000} value={answers[i]||''}
              aria-describedby={auto?formatID:undefined}
              onChange={e=>{const value=e.target.value;setAnswers(prev=>prev.map((a,j)=>i===j?value:a));}}/></label>
            {auto&&<p className="metadata" id={formatID}>{mathAnswerFormats} 其他形式由教师批阅。</p>}
          </article>;
        })}
        <button disabled={busy}>提交作业</button>
      </form>)}
    </>}
    {detail&&<>
      {teacher&&<button disabled={busy} onClick={()=>void run(()=>openAssignment(detail.assignment,submissionPage),true)}>返回提交列表</button>}
      <p>{teacher?detail.student:'我的提交'} · {dateLabel(detail.created_at)}</p>
      {teacher&&detail.reviewed_at&&<PublishedCommentEditor key={detail.id} token={token}
        detail={detail} busy={busy} enabled={commentsEnabled} onPublish={(revision,comments)=>run(async()=>{
          await request(token,'/api/submissions/'+detail.id+'/comments','POST',{revision,comments});
          await loadSubmission(detail.id);
          setNotice('评语已发布');
        })}/>}
      {detail.reviewed_at?<PublishedFeedback key={detail.id} token={token} detail={detail} teacher={teacher} busy={busy}
        onChange={(number,action)=>void run(async()=>{
          const {type,...body}=action;
          const result = await request<{outcome?:'passed'|'returned'|'pending_review'}>(
            token,'/api/submissions/'+detail.id+'/questions/'+number+'/'+type,'POST',body);
          await loadSubmission(detail.id);
          setFocusQuestion(number);
          countsChanged();
          const messages = {passed:'系统判定订正通过',returned:'系统已退回，再核对答案后提交',pending_review:'订正已提交'};
          setNotice(type==='correction'?messages[result.outcome??'pending_review']:
            {confirm:'已确认订正',return:'订正已退回'}[type]);
        })}/>:teacher?<ReviewForm key={detail.id} token={token} detail={detail} busy={busy} commentsEnabled={commentsEnabled}
        onReview={(marks,teacherComments)=>void run(async()=>{
          await request(token,'/api/submissions/'+detail.id+'/review','POST',{marks,teacher_comments:teacherComments});
          await loadSubmission(detail.id);
          setNotice('反馈已发布');
        })}/>:<><p role="status">等待教师批阅</p>{detail.answers.map((answer,i)=><article key={i}><strong>第 {i+1} 题原答案</strong><pre>{answer}</pre></article>)}</>}
    </>}
  </section>;
}
