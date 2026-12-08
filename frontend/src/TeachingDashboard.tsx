import {useEffect,useId} from 'react';
import {useAssignmentWorklist,workItemAction,workItemText,type WorkItem} from './AssignmentWorklist';
import {MistakeCountBadge,mistakeCategories,mistakeCategoryLabels} from './AssignmentFeedback';
import './TeachingDashboard.css';

type QueueKind = keyof typeof workItemText;
const previewLimit = 4;
const queues = {
  to_review:{title:'待批阅答卷',empty:'暂无待批阅答卷',symbol:'≡',questionStatus:'待批阅'},
  to_confirm:{title:'待批复订正',empty:'暂无待批复订正',symbol:'↺',questionStatus:'待批复'},
  to_submit:{title:'未提交作业',empty:'暂无未提交作业',symbol:'≡',questionStatus:'待提交'},
};

function MonitorValue({count,unit}:{count?:number|null;unit:string}) {
  return <p className="monitor-value">
    {count??'—'}{count!=null&&<span>{unit}</span>}
  </p>;
}

function AssignmentMonitor({kind,items,total,questionTotal,onOpen,onAssignments}:{
  kind:QueueKind;items?:WorkItem[];total?:number;questionTotal?:number;
  onOpen:(item:WorkItem,confirm?:boolean)=>void;onAssignments:()=>void;
}) {
  const {title,empty,symbol,questionStatus} = queues[kind];
  const text = workItemText[kind];
  return <section className="monitor-card" aria-labelledby={'monitor-'+kind}>
    <div className="monitor-card-heading">
      <span className="monitor-symbol" data-kind={kind} aria-hidden="true">{symbol}</span>
      <h4 id={'monitor-'+kind}>{title}</h4>
      <div className="monitor-card-totals">
        <MonitorValue count={total} unit="份"/>
        <p className="monitor-question-total">共 {questionTotal??'—'} 题{questionStatus}</p>
      </div>
    </div>
    {items&&!items.length&&<p className="monitor-empty">{empty}</p>}
    {items&&items.length>0&&<ul className="monitor-items">
      {items.map(item=><li key={item.submission_id??item.assignment_id}>
        <div className="monitor-item-copy">
          <strong>{item.title}</strong>
          <p>{text.detail(item)}</p>
        </div>
        <button className="monitor-item-action" type="button" aria-label={workItemAction(kind,item)}
          onClick={()=>onOpen(item,kind==='to_confirm')}>
          {text.action} <span aria-hidden="true">→</span>
        </button>
      </li>)}
    </ul>}
    <button className="monitor-card-link" type="button" onClick={onAssignments}>查看全部待办 <span aria-hidden="true">↗</span></button>
  </section>;
}

export function TeachingDashboard({token,teacher,onOpen,onAssignments,onMistakes,onPendingChange}:{
  token:string;teacher:boolean;onOpen:(item:WorkItem,confirm?:boolean)=>void;
  onAssignments:()=>void;onMistakes:(status?:string)=>void;onPendingChange:(count:number|null)=>void;
}) {
  const {data,mistakeSummary,error,mistakesError,loading,refresh} = useAssignmentWorklist(token,0,previewLimit,!teacher);
  const pendingMistakes = mistakeSummary?.pending??null;
  const countID = useId();
  const kinds:QueueKind[] = teacher?['to_review','to_confirm']:['to_submit'];
  useEffect(()=>{
    if (!teacher&&!loading) onPendingChange(pendingMistakes);
  },[teacher,loading,pendingMistakes,onPendingChange]);
  return <section className="teaching-dashboard" aria-labelledby="teaching-dashboard-title">
    <header className="teaching-dashboard-hero">
      <span className="dashboard-hero-role">{teacher?'教师空间':'学生空间'}</span>
      <h2 id="teaching-dashboard-title">工作台</h2>
      <p>{teacher?'查看本班尚待批阅的答卷和需要确认的订正。':'查看你还没提交的作业，继续处理需要订正的错题。'}</p>
      <div className="dashboard-hero-decoration" aria-hidden="true"><i/><i/><i/></div>
    </header>
    <section className="teaching-monitor" aria-labelledby="teaching-monitor-title" aria-busy={loading}>
      <div className="teaching-monitor-header">
        <h3 id="teaching-monitor-title">监测面板</h3>
        <button className="button-quiet monitor-refresh" type="button" onClick={refresh} disabled={loading}>
          <span aria-hidden="true">↻</span> 刷新监测
        </button>
      </div>
      {!data&&loading&&<p role="status">正在加载教学待办…</p>}
      {error&&<p role="alert">无法刷新待办。{error}</p>}
      <div className="monitor-grid">
        {kinds.map(kind=><AssignmentMonitor key={kind} kind={kind} items={data?.[kind]} total={data?.[`${kind}_total`]}
          questionTotal={data?.[`${kind}_question_total`]}
          onOpen={onOpen} onAssignments={onAssignments}/>)}
        {!teacher&&<section className="monitor-card" aria-labelledby="monitor-mistakes-title">
          <div className="monitor-card-heading">
            <span className="monitor-symbol" data-kind="mistakes" aria-hidden="true">⌑</span>
            <h4 id="monitor-mistakes-title">待订正错题</h4>
            <MonitorValue count={pendingMistakes} unit="题"/>
          </div>
          {pendingMistakes===0&&<p className="monitor-empty">暂无待订正错题</p>}
          {mistakesError&&<p role="alert">无法刷新错题数量。{mistakesError}</p>}
          <div className="monitor-mistake-links" role="group" aria-label="按订正状态查看错题">
            {mistakeCategories.map(status=>
              <button className="button-quiet" key={status} type="button" aria-describedby={countID+'-'+status}
                onClick={()=>onMistakes(status==='all'?'':status)}>
                <span className="mistake-category-dot" data-status={status} aria-hidden="true"/>
                <span>{mistakeCategoryLabels[status]}</span>
                <MistakeCountBadge count={mistakeSummary?.counts?.[status]} descriptionID={countID+'-'+status} className="monitor-status-count"/>
              </button>)}
          </div>
          <button className="monitor-card-link" type="button" onClick={()=>onMistakes()}>打开错题本 <span aria-hidden="true">↗</span></button>
        </section>}
      </div>
    </section>
  </section>;
}
