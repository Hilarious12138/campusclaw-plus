import {useState, type FormEvent} from 'react';
import {request, type Citation} from './api';
import {CommentDraftButton, teacherCommentLimit, useCommentDraft} from './AssignmentCommentEditor';

export type Question = {
  prompt:string;
  rubric:string;
  grading_mode?:'manual'|'math_exact';
  expected_answer?:string;
};
export type Assignment = {id:string; title:string; due_at:string; published_at:string|null; questions:Question[]};
export type Submission = {id:string; assignment_id:string; student:string; created_at:string; reviewed_at:string|null};
type Mark = {score:number; comment:string; needs_correction:boolean; reason:string; chunk_id:string};
type CorrectionSource = 'system'|'teacher';
type ReturnedCorrection = {round:number; answer:string; reason:string; returned_at:string; source?:CorrectionSource};
export type Feedback = Mark & {
  number:number;
  round:number;
  history:ReturnedCorrection[];
  correction:string;
  confirmed_at:string|null;
  grading_source?:'system'|'teacher';
  teacher_comment?:string;
  correction_source?:CorrectionSource;
};
export type CorrectionAction =
  | {type:'correction'; round:number; answer:string}
  | {type:'return'; round:number; reason:string}
  | {type:'confirm'; round:number};
type FeedbackStatus = 'pending'|'submitted'|'returned'|'confirmed';
export type Detail = Submission & {
  assignment:Assignment;
  answers:string[];
  feedback:Feedback[];
  suggested_marks?:(Mark|null)[];
  comment_revision:number;
};
export type Mistake = Feedback & {submission_id:string; assignment_id:string; title:string; prompt:string; answer:string; status:FeedbackStatus};
export const feedbackStatus = {
  pending:'待首次订正', submitted:'待老师批复', returned_once:'首次退回', returned_again:'再次退回', confirmed:'订正通过',
};
export const mistakeCategoryLabels = {all:'全部错题',...feedbackStatus};
export type MistakeCategory = keyof typeof mistakeCategoryLabels;
export const mistakeCategories = Object.keys(mistakeCategoryLabels) as MistakeCategory[];
export type MistakeCounts = Record<MistakeCategory,number>;
export type MistakePage = {items:Mistake[]; pending:number; counts:MistakeCounts};
export const mathAnswerFormats = '可填写整数、小数、分数或单变量答案，如 −4、0.25、1/4、x=7。';
export const explainError = (e:unknown) => e instanceof Error ? e.message : '操作未完成，请稍后重试';

export function MistakeCountBadge({count,descriptionID,className}:{
  count?:number;descriptionID:string;className:string;
}) {
  return <>
    <span className={'mistake-count-badge '+className} aria-hidden="true">{count??'—'}</span>
    <span id={descriptionID} hidden>{count===undefined?'数量待确认':count+' 题'}</span>
  </>;
}

export function QuestionCriteria({question}:{question:Question}) {
  if (question.grading_mode==='math_exact') {
    return <p><strong>数学自动批改</strong> · 标准答案 {question.expected_answer}</p>;
  }
  return <p><strong>评分点</strong> {question.rubric}</p>;
}

export function FeedbackComment({feedback}:{feedback:Feedback}) {
  const system = feedback.grading_source === 'system';
  return <>
    <p><strong>{system?'系统判分':'教师批阅'}</strong>{(system||!feedback.teacher_comment)&&' '+feedback.comment}</p>
    {feedback.teacher_comment&&<p><strong>教师评语</strong> {feedback.teacher_comment}</p>}
  </>;
}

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
    <button className="button-quiet" type="button" disabled={busy} onClick={()=>source ? setSource(null) : void open()}>{source?'收起引用':'查看讲义引用'}</button>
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
  return <details className="reference-picker">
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

export function ReviewForm({token, detail, busy, commentsEnabled, onReview}:{
  token:string;detail:Detail;busy:boolean;commentsEnabled:boolean;onReview:(marks:Mark[],teacherComments?:string[])=>void;
}) {
  const [marks,setMarks] = useState(()=>detail.assignment.questions.map(()=>({score:'',comment:'',needs_correction:false,reason:'',chunk_id:''})));
  const [hasDraft,setHasDraft] = useState(false);
  const {loading,error,generate} = useCommentDraft(token,detail.id);
  const drafts = hasDraft?marks.map(mark=>mark.comment.trim()):undefined;
  const invalidDraft = drafts?.some(comment=>!comment||comment.length>teacherCommentLimit);
  function patch(i:number,field:Partial<(typeof marks)[number]>) {
    setMarks(items=>items.map((item,index)=>index===i?{...item,...field}:item));
  }
  function submit(e:FormEvent) {
    e.preventDefault();
    if (busy||loading||invalidDraft) return;
    onReview(marks.map((mark,i)=>detail.suggested_marks?.[i] ?? {...mark,score:Number(mark.score)}),drafts);
  }
  return <form onSubmit={submit}>
    {commentsEnabled&&<CommentDraftButton busy={busy} loading={loading} onGenerate={()=>void generate(comments=>{
      setMarks(items=>items.map((mark,i)=>({...mark,comment:comments[i]})));
      setHasDraft(true);
    })}/>}
    {loading&&<p role="status">正在生成评语草稿，完成后可编辑。</p>}
    {error&&<p role="alert">{error}</p>}
    {error&&!hasDraft&&<button className="button-quiet" type="button" disabled={busy||loading}
      onClick={()=>setHasDraft(true)}>手动填写整卷评语</button>}
    {hasDraft&&<p className="metadata">每题最多 300 字。人工题填写分数后，评语会随批阅一并发布。</p>}
    {detail.assignment.questions.map((q,i)=>{
      const suggested = detail.suggested_marks?.[i];
      const commentInput = <label>第 {i+1} 题评语<textarea aria-label={'第 '+(i+1)+' 题评语'} required maxLength={hasDraft?teacherCommentLimit:2000}
        value={marks[i].comment} onChange={e=>patch(i,{comment:e.target.value})}/></label>;
      return <fieldset key={i} disabled={busy||loading}>
        <legend>第 {i+1} 题</legend>
        <pre>{q.prompt}</pre>
        <QuestionCriteria question={q}/>
        <strong>原答案</strong><pre>{detail.answers[i]}</pre>
        {suggested ? <>
          <p className="status-chip" data-state="succeeded">系统判分 · {suggested.score} / 100</p>
          <p>{suggested.comment}</p>
          {suggested.needs_correction&&<p><strong>需订正</strong> {suggested.reason}</p>}
          {hasDraft&&commentInput}
        </> : <>
          <p className="status-chip" data-state="pending">待人工批阅</p>
          <label>第 {i+1} 题分数<input type="number" min={0} max={100} step={1} required value={marks[i].score} onChange={e=>patch(i,{score:e.target.value})}/></label>
          {commentInput}
          <label className="check"><input type="checkbox" checked={marks[i].needs_correction} onChange={e=>patch(i,{needs_correction:e.target.checked})}/>第 {i+1} 题需订正</label>
          {marks[i].needs_correction&&<label>第 {i+1} 题错因<input required maxLength={200} value={marks[i].reason} onChange={e=>patch(i,{reason:e.target.value})}/></label>}
          <ReferencePicker token={token} selected={marks[i].chunk_id} onSelect={chunk_id=>patch(i,{chunk_id})}/>
        </>}
      </fieldset>;
    })}
    <button disabled={busy||loading||invalidDraft}>发布批阅反馈</button>
  </form>;
}

export function AnswerComparison({answer,correction}:{answer:string;correction:string}) {
  return <div className="answer-comparison">
    <div><strong>原答案</strong><pre>{answer}</pre></div>
    <div><strong>订正答案</strong><pre>{correction||'尚未提交订正'}</pre></div>
  </div>;
}

function returnLabel(item:ReturnedCorrection) {
  return (item.source==='system'?'系统判定':'教师批复')+' · '+new Date(item.returned_at).toLocaleString('zh-CN',{hour12:false});
}

export function LatestCorrectionReturn({history}:{history:ReturnedCorrection[]}) {
  const item = history.at(-1);
  if (!item) return null;
  return <div className="return-note">
    <p><strong>上次退回意见</strong> {item.reason}</p>
    <p className="metadata">{returnLabel(item)}</p>
  </div>;
}

export function CorrectionHistory({history}:{history:ReturnedCorrection[]}) {
  if (!history.length) return null;
  return <details className="correction-history">
    <summary>退回记录（{history.length}）</summary>
    {history.map(item=><div className="history-entry" key={item.round}>
      <strong>第 {item.round} 次订正</strong>
      <p className="metadata">{returnLabel(item)}</p>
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

export function CorrectionBadge({status,feedback,showRound=false}:{
  status:FeedbackStatus;feedback:Feedback;showRound?:boolean;
}) {
  const key = status==='returned'?(feedback.history.length>1?'returned_again':'returned_once'):status;
  return <span className="status-chip" data-state={key}>
    <span>{feedbackStatus[key]}</span>
    {status==='confirmed'&&<span> · {feedback.correction_source==='system'?'系统判定':'教师批复'}</span>}
    {showRound&&<span> · 第 {feedback.round} 轮</span>}
  </span>;
}

export function PublishedFeedback({token,detail,teacher,busy,onChange}:{token:string;detail:Detail;teacher:boolean;busy:boolean;onChange:(number:number,action:CorrectionAction)=>void}) {
  const [corrections,setCorrections] = useState<Record<string,string>>({});
  const [returns,setReturns] = useState<Record<string,string>>({});
  return <>
    <p>平均分 {Math.round(detail.feedback.reduce((sum,f)=>sum+f.score,0)/detail.feedback.length)} / 100</p>
    {detail.feedback.map(f=>{
      const key = f.number+'-'+f.round;
      const status=correctionStatus(f);
      const auto = detail.assignment.questions[f.number-1].grading_mode==='math_exact';
      const formatID = 'correction-format-'+f.number;
      return <article className="feedback-card" key={f.number} id={'feedback-'+f.number} tabIndex={-1}>
        <div className="mistake-heading">
          <h3>第 {f.number} 题 · {f.score} / 100</h3>
          {f.needs_correction&&<CorrectionBadge status={status} feedback={f} showRound/>}
        </div>
        <pre className="question-prompt">{detail.assignment.questions[f.number-1].prompt}</pre>
        <FeedbackComment feedback={f}/>
        {f.reason&&<p><strong>错因</strong> {f.reason}</p>}
        {status==='returned'&&<LatestCorrectionReturn history={f.history}/>}
        {f.needs_correction ? <AnswerComparison answer={detail.answers[f.number-1]} correction={f.correction}/> : <><strong>原答案</strong><pre>{detail.answers[f.number-1]}</pre></>}
        <CorrectionHistory history={f.history}/>
        {f.chunk_id&&<FeedbackSource token={token} id={f.chunk_id}/>}
        {f.needs_correction&&!teacher&&!f.correction&&<form key={key} onSubmit={e=>{
          e.preventDefault();
          onChange(f.number,{type:'correction',round:f.round,answer:corrections[key]});
        }}>
          <label>第 {f.number} 题订正<textarea required maxLength={4000} value={corrections[key]||''} aria-describedby={auto?formatID:undefined}
            onChange={e=>setCorrections({...corrections,[key]:e.target.value})}/></label>
          {auto&&<p className="metadata" id={formatID}>{mathAnswerFormats} 这类答案会自动判定，解题过程由教师批复。</p>}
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
