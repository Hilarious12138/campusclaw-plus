import {useRef,useState} from 'react';
import {request,type Citation} from './api';
import {explainError} from './AssignmentFeedback';

type HintResult =
  | {status:'no_evidence'}
  | {status:'ready'; hint:string; source:Citation; fixture:boolean};

export function CorrectionHint({token,submission,number}:{token:string;submission:string;number:number}) {
  const [result,setResult] = useState<HintResult|null>(null);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const inFlight = useRef(false);

  async function generate() {
    if (inFlight.current || result?.status==='ready') return;
    inFlight.current=true;
    setLoading(true);
    setError('');
    try {
      setResult(await request<HintResult>(token,'/api/submissions/'+submission+'/questions/'+number+'/hint','POST'));
    } catch (e) {
      setError(explainError(e));
    } finally {
      inFlight.current=false;
      setLoading(false);
    }
  }

  return <div>
    {result?.status!=='ready'&&<button className="button-quiet hint-action" type="button" disabled={loading} onClick={()=>void generate()}>
      {loading?'正在找依据并生成提示…':error?'重试订正提示':'给我一个订正提示'}
    </button>}
    {error&&<p role="alert">{error}</p>}
    {result?.status==='no_evidence'&&<p role="status">本班讲义中未找到相关依据，可先参考教师评语。</p>}
    {result?.status==='ready'&&<div className="feedback-source hint-result" role="status">
      <strong>{result.fixture?'订正提示（测试替身）':'AI 订正提示'}</strong>
      <p>{result.hint}</p>
      <details>
        <summary>依据：{result.source.material_title} · 切片 {result.source.chunk_index}</summary>
        <pre>{result.source.excerpt}</pre>
      </details>
    </div>}
  </div>;
}
