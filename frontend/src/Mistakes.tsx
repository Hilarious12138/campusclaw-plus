import {useEffect,useId,useRef,useState,type FormEvent,type KeyboardEvent} from 'react';
import {request} from './api';
import {CorrectionHint} from './CorrectionHint';
import {AnswerComparison,CorrectionBadge,CorrectionHistory,FeedbackComment,FeedbackSource,LatestCorrectionReturn,MistakeCountBadge,explainError,mistakeCategories,mistakeCategoryLabels,type Assignment,type MistakePage} from './AssignmentFeedback';
import './Mistakes.css';

const pageSize = 20;
const blank = {assignment:'',reason:''};
const tabs = mistakeCategories.map(key=>({key,value:key==='all'?'':key,label:mistakeCategoryLabels[key]}));

type Result = {query:string;filterKey:string;data:MistakePage}|{query:string;error:string};

export function Mistakes({token,openCorrection,hintEnabled,status,onStatusChange}:{
  token:string;openCorrection:(id:string,number:number)=>void;hintEnabled:boolean;
  status:string;onStatusChange:(status:string)=>void;
}) {
  const [result,setResult] = useState<Result|null>(null);
  const [assignments,setAssignments] = useState<Assignment[]>([]);
  const [assignmentError,setAssignmentError] = useState('');
  const [assignmentRetry,setAssignmentRetry] = useState(0);
  const [fields,setFields] = useState(blank);
  const [applied,setApplied] = useState(blank);
  const [page,setPage] = useState(0);
  const [retry,setRetry] = useState(0);
  const tabId = useId();
  const tabButtons = useRef<(HTMLButtonElement|null)[]>([]);
  const selectedIndex = Math.max(0,tabs.findIndex(tab=>tab.value===status));
  const currentTab = tabs[selectedIndex];
  const filters = new URLSearchParams();
  if (applied.assignment) filters.set('assignment_id',applied.assignment);
  if (applied.reason) filters.set('reason',applied.reason);
  const filterKey = filters.toString();
  const params = new URLSearchParams(filters);
  params.set('limit',String(pageSize));
  params.set('offset',String(page*pageSize));
  if (currentTab.value) params.set('status',currentTab.value);
  const query = params.toString();
  const currentResult = result?.query===query ? result : null;
  const data = currentResult&&'data' in currentResult ? currentResult.data : null;
  const error = currentResult&&'error' in currentResult ? currentResult.error : '';
  const busy = currentResult===null;
  const stats = result&&'data' in result&&result.filterKey===filterKey ? result.data : null;
  const currentCount = stats?.counts?.[currentTab.key];
  const hasNext = currentCount===undefined ? data?.items.length===pageSize : currentCount>(page+1)*pageSize;

  useEffect(()=>{
    let active = true;
    request<Assignment[]>(token,'/api/assignments?limit=100')
      .then(rows=>{if(active)setAssignments(rows);})
      .catch(e=>{if(active)setAssignmentError(explainError(e));});
    return ()=>{active=false;};
  },[token,assignmentRetry]);

  useEffect(()=>{
    let active = true;
    request<MistakePage>(token,'/api/mistakes?'+query)
      .then(data=>{if(active)setResult({query,filterKey,data});})
      .catch(e=>{if(active)setResult({query,error:explainError(e)});});
    return ()=>{active=false;};
  },[token,query,filterKey,retry]);

  function refresh() {
    setResult(null);
    setRetry(value=>value+1);
  }

  function filter(e:FormEvent) {
    e.preventDefault();
    setPage(0);
    setApplied({assignment:fields.assignment,reason:fields.reason.trim()});
    refresh();
  }

  function selectTab(index:number) {
    if (index===selectedIndex) return;
    setPage(0);
    onStatusChange(tabs[index].value);
  }

  function handleTabKeys(e:KeyboardEvent<HTMLButtonElement>,index:number) {
    const navigation:Record<string,number> = {
      ArrowLeft:(index+tabs.length-1)%tabs.length,
      ArrowRight:(index+1)%tabs.length,
      Home:0,
      End:tabs.length-1,
    };
    const next = navigation[e.key];
    if (typeof next!=='number') return;
    e.preventDefault();
    selectTab(next);
    tabButtons.current[next]?.focus();
  }

  return <section className="mistakes" aria-label="我的错题本">
    <div className="section-heading">
      <h2>我的错题本</h2>
      {stats&&<p className="status-chip" data-state={stats.pending?'pending':'confirmed'} role="status">待订正 {stats.pending} 题</p>}
    </div>
    <div className="mistake-tabs" role="tablist" aria-label="订正状态">
      {tabs.map(({key,label},index)=><button key={key} type="button" role="tab" id={tabId+'-'+index}
        aria-selected={selectedIndex===index} aria-controls={tabId+'-panel'} tabIndex={selectedIndex===index?0:-1}
        aria-describedby={tabId+'-count-'+key} ref={button=>{tabButtons.current[index]=button;}}
        onClick={()=>selectTab(index)} onKeyDown={e=>handleTabKeys(e,index)}>
        <span className="mistake-category-dot" data-status={key} aria-hidden="true"/>
        <span>{label}</span>
        <MistakeCountBadge count={stats?.counts?.[key]} descriptionID={tabId+'-count-'+key} className="mistake-tab-count"/>
      </button>)}
    </div>
    <div id={tabId+'-panel'} role="tabpanel" aria-labelledby={tabId+'-'+selectedIndex}>
      <form className="mistake-filters" onSubmit={filter}>
        <label>按作业<select aria-label="按作业" value={fields.assignment} onChange={e=>setFields({...fields,assignment:e.target.value})}>
          <option value="">全部作业</option>{assignments.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}
        </select></label>
        <label>错因关键词<input maxLength={200} value={fields.reason} onChange={e=>setFields({...fields,reason:e.target.value})}/></label>
        <button disabled={busy}>筛选错题</button>
      </form>
      {assignmentError&&<div role="alert">
        无法加载作业筛选。{assignmentError}{' '}
        <button type="button" className="button-quiet" onClick={()=>{setAssignmentError('');setAssignmentRetry(value=>value+1);}}>重试作业列表</button>
      </div>}
      {busy&&<p className="empty-state" role="status">正在加载错题…</p>}
      {error&&<div role="alert">
        {error}{' '}<button type="button" className="button-quiet" onClick={refresh}>重试</button>
      </div>}
      {data&&!data.items.length&&<p className="empty-state">没有符合条件的错题</p>}
      {data?.items.map(m=><article className="mistake-card" key={m.submission_id+'-'+m.number}>
        <div className="mistake-heading"><h3>{m.title} · 第 {m.number} 题</h3><CorrectionBadge status={m.status} feedback={m}/></div>
        <pre className="question-prompt">{m.prompt}</pre>
        <p><strong>错因</strong> {m.reason}</p>
        <FeedbackComment feedback={m}/>
        <AnswerComparison answer={m.answer} correction={m.correction}/>
        {m.status==='returned'&&<LatestCorrectionReturn history={m.history}/>}
        <CorrectionHistory history={m.history}/>
        {m.chunk_id&&<FeedbackSource token={token} id={m.chunk_id}/>}
        {hintEnabled&&(m.status==='pending'||m.status==='returned')&&<CorrectionHint token={token} submission={m.submission_id} number={m.number}/>}
        <button type="button" onClick={()=>openCorrection(m.submission_id,m.number)}>{m.status==='pending'?'去订正':m.status==='returned'?'去重新订正':'查看作业反馈'}</button>
      </article>)}
      {page>0&&<button type="button" className="button-quiet" disabled={busy} onClick={()=>setPage(p=>p-1)}>上一页</button>}
      {hasNext&&<button type="button" className="button-quiet" disabled={busy} onClick={()=>setPage(p=>p+1)}>下一页</button>}
    </div>
  </section>;
}
