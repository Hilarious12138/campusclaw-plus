import {useState, type FormEvent} from 'react';
import {request, type Citation} from './api';

export type Question = {prompt:string; rubric:string};
export type Assignment = {id:string; title:string; due_at:string; published_at:string|null; questions:Question[]};
export type Submission = {id:string; assignment_id:string; student:string; created_at:string; reviewed_at:string|null};
type Mark = {score:number; comment:string; needs_correction:boolean; reason:string; chunk_id:string};
type ReturnedCorrection = {round:number; answer:string; reason:string; returned_at:string};
export type Feedback = Mark & {number:number; round:number; history:ReturnedCorrection[]; correction:string; confirmed_at:string|null};
export type CorrectionAction =
  | {type:'correction'; round:number; answer:string}
  | {type:'return'; round:number; reason:string}
  | {type:'confirm'; round:number};
type FeedbackStatus = 'pending'|'submitted'|'returned'|'confirmed';
export type Detail = Submission & {assignment:Assignment; answers:string[]; feedback:Feedback[]};
export type Mistake = Feedback & {submission_id:string; assignment_id:string; title:string; prompt:string; answer:string; status:FeedbackStatus};
export type MistakePage = {items:Mistake[]; pending:number};
export const feedbackStatus = {pending:'待订正', submitted:'已提交订正', returned:'需重新订正', confirmed:'已确认'};
export const explainError = (e:unknown) => e instanceof Error ? e.message : '操作未完成，请稍后重试';

export function FeedbackSource({token, id}:{token:string; id:string}) {
  const [source,setSource] = useState<Citation|null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function open() {
    setBusy(true);
    setError('');
    try {setSource(await request<Citation>(token,'/api/retrieval/chunks/'+id));}
    catch (e) {setError(explainError(e));}
    finally {setBusy(false);}
  }
  return <div>
    <button type="button" disabled={busy} onClick={()=>source ? setSource(null) : void open()}>{source?'收起引用':'查看讲义引用'}</button>
    {error&&<p role="alert">{error}</p>}
    {source&&<div className="feedback-source"><strong>{source.material_title} · 切片 {source.chunk_index}</strong><pre>{source.excerpt}</pre></div>}
  </div>;
}

function ReferencePicker({token,selected,onSelect}:{token:string;selected:string;onSelect:(id:string)=>void}) {
  const [query,setQuery] = useState('');
  const [hits,setHits] = useState<Citation[]>([]);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  async function search() {
    setBusy(true);
    setNotice('');
    try {
      const data = await request<{hits:Citation[]}>(token,'/api/retrieval/search','POST',{query,mode:'keyword'});
      setHits(data.hits);
      setNotice(data.hits.length ? '' : '本班暂无匹配的讲义片段');
    } catch (e) {setNotice(explainError(e));}
    finally {setBusy(false);}
  }
  return <details>
    <summary>{selected?'已关联讲义引用':'关联本班讲义（可选）'}</summary>
    <label>讲义关键词<input value={query} maxLength={1000} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/></label>
    <button type="button" disabled={busy||!query.trim()} onClick={()=>void search()}>{busy?'正在检索…':'检索讲义'}</button>
    {selected&&<button type="button" onClick={()=>onSelect('')}>移除引用</button>}
    {notice&&<p role="status">{notice}</p>}
    {hits.map(hit=><div className="feedback-source" key={hit.chunk_id}>
      <strong>{hit.material_title} · 切片 {hit.chunk_index}</strong>
      <pre>{hit.excerpt}</pre>
      <button type="button" aria-pressed={selected===hit.chunk_id} onClick={()=>onSelect(hit.chunk_id)}>{selected===hit.chunk_id?'已选此片段':'选用此片段'}</button>
    </div>)}
  </details>;
}

export function ReviewForm({token, detail, busy, onReview}:{token:string;detail:Detail;busy:boolean;onReview:(marks:Mark[])=>void}) {
  const [marks,setMarks] = useState(()=>detail.assignment.questions.map(()=>({score:'',comment:'',needs_correction:false,reason:'',chunk_id:''})));
  function patch(i:number,field:Partial<(typeof marks)[number]>) {
    setMarks(items=>items.map((item,index)=>index===i?{...item,...field}:item));
  }
  function submit(e:FormEvent) {
    e.preventDefault();
    onReview(marks.map(mark=>({...mark,score:Number(mark.score)})));
  }
  return <form onSubmit={submit}>
    {detail.assignment.questions.map((q,i)=><fieldset key={i} disabled={busy}>
      <legend>第 {i+1} 题</legend>
      <pre>{q.prompt}</pre>
      <p><strong>评分点</strong> {q.rubric}</p>
      <strong>原答案</strong><pre>{detail.answers[i]}</pre>
      <label>第 {i+1} 题分数<input type="number" min={0} max={100} step={1} required value={marks[i].score} onChange={e=>patch(i,{score:e.target.value})}/></label>
      <label>第 {i+1} 题评语<textarea required maxLength={2000} value={marks[i].comment} onChange={e=>patch(i,{comment:e.target.value})}/></label>
      <label className="check"><input type="checkbox" checked={marks[i].needs_correction} onChange={e=>patch(i,{needs_correction:e.target.checked})}/>第 {i+1} 题需订正</label>
      {marks[i].needs_correction&&<label>第 {i+1} 题错因<input required maxLength={200} value={marks[i].reason} onChange={e=>patch(i,{reason:e.target.value})}/></label>}
      <ReferencePicker token={token} selected={marks[i].chunk_id} onSelect={chunk_id=>patch(i,{chunk_id})}/>
    </fieldset>)}
    <button disabled={busy}>发布批阅反馈</button>
  </form>;
}

export function AnswerComparison({answer,correction}:{answer:string;correction:string}) {
  return <div className="answer-comparison">
    <div><strong>原答案</strong><pre>{answer}</pre></div>
    <div><strong>订正答案</strong><pre>{correction||'尚未提交订正'}</pre></div>
  </div>;
}

export function CorrectionHistory({history}:{history:ReturnedCorrection[]}) {
  if (!history.length) return null;
  return <details>
    <summary>退回记录（{history.length}）</summary>
    {history.map(item=><div className="feedback-source" key={item.round}>
      <strong>第 {item.round} 次订正</strong>
      <pre>{item.answer}</pre>
      <p><strong>退回意见</strong> {item.reason}</p>
    </div>)}
  </details>;
}

function correctionStatus(f:Feedback):FeedbackStatus {
  if (f.confirmed_at) return 'confirmed';
  if (f.correction) return 'submitted';
  return f.history.length ? 'returned' : 'pending';
}

export function PublishedFeedback({token,detail,teacher,busy,onChange}:{token:string;detail:Detail;teacher:boolean;busy:boolean;onChange:(number:number,action:CorrectionAction)=>void}) {
  const [corrections,setCorrections] = useState<Record<string,string>>({});
  const [returns,setReturns] = useState<Record<string,string>>({});
  return <>
    <p>平均分 {Math.round(detail.feedback.reduce((sum,f)=>sum+f.score,0)/detail.feedback.length)} / 100</p>
    {detail.feedback.map(f=>{
      const key = f.number+'-'+f.round;
      const latest = f.history.at(-1);
      return <article key={f.number} id={'feedback-'+f.number}>
        <h3>第 {f.number} 题 · {f.score} / 100</h3>
        <pre>{detail.assignment.questions[f.number-1].prompt}</pre>
        <p><strong>教师评语</strong> {f.comment}</p>
        {f.reason&&<p><strong>错因</strong> {f.reason}</p>}
        {f.needs_correction&&<p role="status">{feedbackStatus[correctionStatus(f)]} · 第 {f.round} 轮</p>}
        {latest&&!f.correction&&<p><strong>上次退回意见</strong> {latest.reason}</p>}
        {f.needs_correction ? <AnswerComparison answer={detail.answers[f.number-1]} correction={f.correction}/> : <><strong>原答案</strong><pre>{detail.answers[f.number-1]}</pre></>}
        <CorrectionHistory history={f.history}/>
        {f.chunk_id&&<FeedbackSource token={token} id={f.chunk_id}/>}
        {f.needs_correction&&!teacher&&!f.correction&&<form key={key} onSubmit={e=>{
          e.preventDefault();
          onChange(f.number,{type:'correction',round:f.round,answer:corrections[key]});
        }}>
          <label>第 {f.number} 题订正<textarea required maxLength={4000} value={corrections[key]||''} onChange={e=>setCorrections({...corrections,[key]:e.target.value})}/></label>
          <button disabled={busy}>提交第 {f.number} 题订正</button>
        </form>}
        {teacher&&f.needs_correction&&f.correction&&!f.confirmed_at&&<>
          <button disabled={busy} onClick={()=>onChange(f.number,{type:'confirm',round:f.round})}>确认第 {f.number} 题订正</button>
          {f.round<10&&<details key={key}><summary>退回第 {f.number} 题订正</summary>
            <form onSubmit={e=>{e.preventDefault();onChange(f.number,{type:'return',round:f.round,reason:returns[key]});}}>
              <label>第 {f.number} 题退回意见<textarea required maxLength={300} value={returns[key]||''} onChange={e=>setReturns({...returns,[key]:e.target.value})}/></label>
              <button disabled={busy}>提交第 {f.number} 题退回</button>
            </form>
          </details>}
        </>}
      </article>;
    })}
  </>;
}
