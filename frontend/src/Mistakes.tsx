import {useEffect,useState,type FormEvent} from 'react';
import {request} from './api';
import {CorrectionHint} from './CorrectionHint';
import {AnswerComparison,CorrectionHistory,FeedbackSource,explainError,feedbackStatus,type Assignment,type MistakePage} from './AssignmentFeedback';

const pageSize = 20;
const blank = {assignment:'',reason:'',status:''};

export function Mistakes({token,openCorrection,hintEnabled}:{token:string;openCorrection:(id:string)=>void;hintEnabled:boolean}) {
  const [data,setData] = useState<MistakePage|null>(null);
  const [assignments,setAssignments] = useState<Assignment[]>([]);
  const [fields,setFields] = useState(blank);
  const [applied,setApplied] = useState(blank);
  const [page,setPage] = useState(0);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [failedFilters,setFailedFilters] = useState(false);
  async function load(p:number,filters:typeof blank,loadAssignments=false) {
    setBusy(true);
    setError('');
    try {
      if (loadAssignments) {
        setAssignments(await request<Assignment[]>(token,'/api/assignments?limit=100'));
        setFailedFilters(false);
      }
      const query = new URLSearchParams({offset:String(p*pageSize)});
      if (filters.assignment) query.set('assignment_id',filters.assignment);
      if (filters.reason.trim()) query.set('reason',filters.reason.trim());
      if (filters.status) query.set('status',filters.status);
      setData(await request<MistakePage>(token,'/api/mistakes?'+query));
      setPage(p);
      setApplied(filters);
    } catch (e) {
      setError(explainError(e));
      if (loadAssignments) setFailedFilters(true);
    } finally {setBusy(false);}
  }
  useEffect(()=>{void load(0,blank,true);},[token]);
  function filter(e:FormEvent) {
    e.preventDefault();
    void load(0,fields);
  }
  return <section aria-label="我的错题本" aria-busy={busy}>
    <h2>我的错题本</h2>
    {data&&<p role="status">待订正 {data.pending} 题</p>}
    <form className="mistake-filters" onSubmit={filter}>
      <label>按作业<select value={fields.assignment} onChange={e=>setFields({...fields,assignment:e.target.value})}>
        <option value="">全部作业</option>{assignments.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}
      </select></label>
      <label>错因关键词<input maxLength={200} value={fields.reason} onChange={e=>setFields({...fields,reason:e.target.value})}/></label>
      <label>订正状态<select value={fields.status} onChange={e=>setFields({...fields,status:e.target.value})}>
        <option value="">全部状态</option>{Object.entries(feedbackStatus).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <button disabled={busy}>筛选错题</button>
    </form>
    {busy&&<p role="status">正在加载错题…</p>}
    {error&&<p role="alert">{error} <button disabled={busy} onClick={()=>void load(0,fields,failedFilters)}>重试</button></p>}
    {!busy&&!error&&!data?.items.length&&<p>没有符合条件的错题</p>}
    {data?.items.map(m=><article key={m.submission_id+'-'+m.number}>
      <div className="mistake-heading"><h3>{m.title} · 第 {m.number} 题</h3><span>{feedbackStatus[m.status]}</span></div>
      <pre>{m.prompt}</pre>
      <p><strong>错因</strong> {m.reason}</p>
      <p><strong>教师评语</strong> {m.comment}</p>
      <AnswerComparison answer={m.answer} correction={m.correction}/>
      {m.status==='returned'&&<p><strong>上次退回意见</strong> {m.history.at(-1)?.reason}</p>}
      <CorrectionHistory history={m.history}/>
      {m.chunk_id&&<FeedbackSource token={token} id={m.chunk_id}/>}
      {hintEnabled&&(m.status==='pending'||m.status==='returned')&&<CorrectionHint token={token} submission={m.submission_id} number={m.number}/>}
      <button type="button" onClick={()=>openCorrection(m.submission_id)}>{m.status==='pending'?'去订正':m.status==='returned'?'去重新订正':'查看作业反馈'}</button>
    </article>)}
    {page>0&&<button disabled={busy} onClick={()=>void load(page-1,applied)}>上一页</button>}
    {data?.items.length===pageSize&&<button disabled={busy} onClick={()=>void load(page+1,applied)}>下一页</button>}
  </section>;
}
