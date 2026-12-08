import {useEffect,useRef,useState} from 'react';
import {request} from './api';
import {explainError,type MistakePage} from './AssignmentFeedback';

export type WorkItem = {
  assignment_id:string;
  title:string;
  submission_id?:string;
  student?:string;
  due_at:string;
  correction_count?:number;
  question_count:number;
};

export const workItemText = {
  to_review: {action:'批阅', detail:(item:WorkItem)=>`${item.student} · ${item.question_count??'—'} 题待批阅`},
  to_confirm: {action:'批复', detail:(item:WorkItem)=>`${item.student} · ${item.question_count??item.correction_count??'—'} 题待批复`},
  to_submit: {action:'去完成', detail:(item:WorkItem)=>
    `还有 ${item.question_count??'—'} 题未提交 · 截止 ${new Date(item.due_at).toLocaleString('zh-CN',{hour12:false})}`},
};

export function workItemAction(kind:keyof typeof workItemText,item:WorkItem) {
  const title = `「${item.title}」`;
  return kind==='to_submit' ? '去完成'+title : `${workItemText[kind].action} ${item.student} 的${title}`;
}

type Worklist = {
  to_review:WorkItem[];
  to_confirm:WorkItem[];
  to_submit:WorkItem[];
  to_review_total:number;
  to_confirm_total:number;
  to_submit_total:number;
  to_review_question_total:number;
  to_confirm_question_total:number;
  to_submit_question_total:number;
};

const pageSize = 20;

function Queue({title,items,total,questionTotal,empty,action,detail,busy,onOpen}:{
  title:string;items:WorkItem[];total:number;empty:string;
  questionTotal:number;
  action:(item:WorkItem)=>string;detail:(item:WorkItem)=>string;
  busy:boolean;onOpen:(item:WorkItem)=>void;
}) {
  return <div className="worklist-queue">
    <h4>{title} <span className="status-chip" data-state={total?'pending':'confirmed'}>{total} 份 · {questionTotal??'—'} 题</span></h4>
    {!items.length&&<p className="metadata">{total?'当前页没有此类待办':empty}</p>}
    <ul className="worklist-items">
      {items.map(item=><li key={item.submission_id??item.assignment_id}>
        <div><strong>{item.title}</strong><p className="metadata">{detail(item)}</p></div>
        <button className="button-quiet" type="button" disabled={busy} onClick={()=>onOpen(item)}>{action(item)}</button>
      </li>)}
    </ul>
  </div>;
}

export function useAssignmentWorklist(token:string,page:number,limit:number,includeMistakes=false) {
  const [data,setData] = useState<Worklist|null>(null);
  const [error,setError] = useState('');
  const [mistakeSummary,setMistakeSummary] = useState<Pick<MistakePage,'pending'|'counts'>|null>(null);
  const [mistakesError,setMistakesError] = useState('');
  const [loading,setLoading] = useState(true);
  const refresh = useRef<(()=>void)|null>(null);
  useEffect(()=>{
    let active = true;
    let inFlight = false;
    let resumeTimer:number|undefined;
    async function load() {
      if (inFlight) return;
      inFlight = true;
      setLoading(true);
      setError('');
      setMistakesError('');
      try {
        const assignments = request<Worklist>(token,'/api/assignments/worklist?limit='+limit+'&offset='+page*limit)
          .then(result=>{if (active) setData(result);})
          .catch(err=>{if (active) setError(explainError(err));});
        const mistakes = includeMistakes ? request<Pick<MistakePage,'pending'|'counts'>>(token,'/api/mistakes?limit=1')
          .then(result=>{if (active) setMistakeSummary(result);})
          .catch(err=>{if (active) setMistakesError(explainError(err));}) : null;
        await Promise.all([assignments,mistakes]);
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    }
    function onResume() {
      if (document.visibilityState==='hidden') return;
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(()=>{
        if (document.visibilityState==='visible') void load();
      },80);
    }
    setData(null);
    setMistakeSummary(null);
    refresh.current = ()=>void load();
    void load();
    window.addEventListener('focus',onResume);
    document.addEventListener('visibilitychange',onResume);
    return ()=>{
      active = false;
      window.clearTimeout(resumeTimer);
      window.removeEventListener('focus',onResume);
      document.removeEventListener('visibilitychange',onResume);
      refresh.current = null;
    };
  },[token,page,limit,includeMistakes]);
  return {data,error,loading,mistakeSummary,mistakesError,refresh:()=>refresh.current?.()};
}

export function AssignmentWorklist({token,teacher,page,busy,onPage,onOpen}:{
  token:string;teacher:boolean;page:number;busy:boolean;onPage:(page:number)=>void;
  onOpen:(item:WorkItem,confirm?:boolean)=>void;
}) {
  const {data,error,loading,refresh} = useAssignmentWorklist(token,page,pageSize);
  const total = data ? (teacher?Math.max(data.to_review_total,data.to_confirm_total):data.to_submit_total) : 0;
  return <section className="assignment-worklist" aria-labelledby="assignment-worklist-title" aria-busy={loading}>
    <div className="assignment-worklist-heading">
      <h3 id="assignment-worklist-title">作业待办</h3>
      <button className="button-quiet" type="button" disabled={loading||busy} onClick={refresh}>刷新待办</button>
    </div>
    {!data&&loading&&<p role="status">正在查看待办…</p>}
    {error&&<p role="alert">无法刷新待办。{error}</p>}
    {data&&<>
      {teacher?<>
        <Queue title="待批阅" items={data.to_review} total={data.to_review_total}
          questionTotal={data.to_review_question_total} empty="暂无待批阅答卷"
          detail={workItemText.to_review.detail} action={item=>workItemAction('to_review',item)}
          busy={busy} onOpen={onOpen}/>
        <Queue title="待批复" items={data.to_confirm} total={data.to_confirm_total}
          questionTotal={data.to_confirm_question_total} empty="暂无待批复订正"
          detail={workItemText.to_confirm.detail} action={item=>workItemAction('to_confirm',item)}
          busy={busy} onOpen={item=>onOpen(item,true)}/>
      </>:<Queue title="未提交作业" items={data.to_submit} total={data.to_submit_total}
        questionTotal={data.to_submit_question_total} empty="暂无未提交作业"
        detail={workItemText.to_submit.detail} action={item=>workItemAction('to_submit',item)} busy={busy} onOpen={onOpen}/>}
      {(page>0||total>(page+1)*pageSize)&&<div className="assignment-actions">
        {page>0&&<button className="button-quiet" type="button" disabled={busy} onClick={()=>onPage(page-1)}>待办上一页</button>}
        <span className="metadata">第 {page+1} 页</span>
        {total>(page+1)*pageSize&&<button className="button-quiet" type="button" disabled={busy} onClick={()=>onPage(page+1)}>待办下一页</button>}
      </div>}
    </>}
  </section>;
}
