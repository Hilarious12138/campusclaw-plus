import {useState, type FormEvent} from 'react';
import {request} from './api';
import type {Detail} from './AssignmentFeedback';

export const teacherCommentLimit = 300;

export function useCommentDraft(token:string, submissionId:string) {
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');

  async function generate(apply:(comments:string[])=>void) {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const draft = await request<{comments:string[]}>(token,'/api/submissions/'+submissionId+'/comment-draft','POST');
      apply(draft.comments);
    } catch (e) {
      const message = e instanceof Error ? e.message : '操作未完成，请稍后重试';
      setError('生成评语失败。'+message);
    } finally {
      setLoading(false);
    }
  }

  return {loading,error,generate};
}

export function CommentDraftButton({busy,loading,onGenerate}:{busy:boolean;loading:boolean;onGenerate:()=>void}) {
  return <button className="button-quiet" type="button" disabled={busy||loading} onClick={onGenerate}>
    {loading?'正在生成本卷评语…':'生成本卷评语'}
  </button>;
}

export function PublishedCommentEditor({token,detail,busy,enabled,onPublish}:{
  token:string;
  detail:Detail;
  busy:boolean;
  enabled:boolean;
  onPublish:(revision:number,comments:string[])=>Promise<boolean>;
}) {
  const [editor,setEditor] = useState<{revision:number;comments:string[]}|null>(null);
  const {loading,error,generate} = useCommentDraft(token,detail.id);
  const currentRevision = detail.comment_revision ?? 0;

  function editComments() {
    const comments = detail.assignment.questions.map((_,i)=>{
      const feedback = detail.feedback.find(mark=>mark.number===i+1);
      const existing = feedback?.teacher_comment ?? (feedback?.grading_source==='system'?'':feedback?.comment??'');
      return existing.length<=teacherCommentLimit?existing:'';
    });
    setEditor({revision:currentRevision,comments});
  }

  async function publish(e:FormEvent) {
    e.preventDefault();
    if (!editor || busy || loading) return;
    if (await onPublish(editor.revision,editor.comments.map(comment=>comment.trim()))) {
      setEditor(null);
    }
  }

  return <section aria-label="教师评语">
    <div className="assignment-actions">
      {enabled&&<CommentDraftButton busy={busy} loading={loading}
        onGenerate={()=>void generate(comments=>setEditor({revision:currentRevision,comments}))}/>}
      {!editor&&<button className="button-quiet" type="button" disabled={busy||loading} onClick={editComments}>
        {currentRevision>0?'编辑评语':'手动填写评语'}
      </button>}
    </div>
    {loading&&<p role="status">正在生成评语草稿，完成后可编辑。</p>}
    {error&&<p role="alert">{error}</p>}
    {editor&&<form onSubmit={publish}>
      <fieldset disabled={busy||loading}>
        <legend>整卷评语</legend>
        <p className="metadata">每题最多 300 字。发布后学生可见。</p>
        {detail.assignment.questions.map((q,i)=><label key={i}>
          第 {i+1} 题评语
          <span className="metadata">{q.prompt}</span>
          <textarea aria-label={'第 '+(i+1)+' 题评语'} required maxLength={teacherCommentLimit} value={editor.comments[i]}
            onChange={e=>{
              const value=e.target.value;
              setEditor({...editor,comments:editor.comments.map((comment,index)=>index===i?value:comment)});
            }}/>
        </label>)}
        <div className="assignment-actions">
          <button type="submit" disabled={editor.comments.some(comment=>!comment.trim())}>发布评语</button>
          <button className="button-quiet" type="button" onClick={()=>setEditor(null)}>取消编辑</button>
        </div>
      </fieldset>
    </form>}
  </section>;
}
