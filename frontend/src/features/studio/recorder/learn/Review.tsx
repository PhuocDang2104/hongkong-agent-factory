import { TraceLink } from '../../TraceLink'
import { ArrowRight, Check, CheckCircle2, ChevronRight, Database, FileCheck2, GitBranch, Play, RotateCcw, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../../language'
import { describe, nameOf, stamp, type Batch, type Catalog, type Draft, type Edit, type Spec, type Workflow } from './contracts'
import { Grid } from './WorkbookView'

export function CatalogView({catalog}:{catalog:Catalog}) {
  const {t,language}=useLanguage()
  return <div className="lr-catalog">
    <p className="lr-kicker"><Database/>{catalog.source} · {catalog.edition}</p>
    <h1>{t('Nguồn và kỹ năng','Sources and skills')}</h1>
    <p>{t('Dữ liệu mô phỏng. PA chỉ có thể ghép các bảng theo quan hệ còn quyền đọc trong graph.',
      'Synthetic data. The assistant may only join tables using graph relationships it can still read.')}</p>
    <div className="lr-topics">
      {Object.entries(catalog.tables).map(([key,table])=><details key={key}>
        <summary>{nameOf(t,key)} <code>{key}</code> <span>{table.rows.length} {t('dòng','rows')}</span></summary>
        <p className="lr-small">{table.binding.example}</p>
        {catalog.paths.filter(p=>p.from===key).map(p=><p key={p.key}><code>{p.key} → {p.to}.code</code> · {p.relation}</p>)}
        {table.binding.policies.map(p=><p className="lr-small" key={p}><b>{p}</b> · {catalog.policies[p]?.[language]}</p>)}
        <Grid data={table}/>
      </details>)}
    </div>
    <h2>{t('Skill khả dụng','Available skills')}</h2>
    {Object.entries(catalog.skills).map(([k,pin])=><div key={k} className="lr-capability">
      <b>{nameOf(t,k)}</b><code>{pin.id}</code><span>{pin.origin==='graph'?catalog.source:'Sandbox'}</span>
    </div>)}
  </div>
}

function Plan({spec,draft,catalog}:{spec:Spec;draft?:Draft;catalog:Catalog}) {
  const {t,language}=useLanguage()
  return <>
    <ol className="lr-plan">
      {spec.nodes.map((step,i)=><li key={i}>
        <div><b>{nameOf(t,step.skill)}</b><span>{describe(step,t)}</span>
          {draft?.suggestion.evidence[i-1]?.length ? <small>{draft.suggestion.evidence[i-1].map(k=>{
            const ms=draft.refs[k]?.ms
            return typeof ms==='number'?k+' · '+stamp(ms):k
          }).join(' / ')}</small>:null}</div>
        <span className={'lr-pin '+step.pin.origin} title={step.pin.tool}>{step.pin.id}</span>
      </li>)}
    </ol>
    <details className="lr-provenance">
      <summary><GitBranch/>{t('Đường dẫn graph và quyền thực thi','Graph paths and runtime permissions')}</summary>
      {Object.entries(spec.bindings).map(([source,binding])=><div key={source}>
        <b>{nameOf(t,source)} · {binding.count} {t('bản ghi','records')}</b>
        <p><code>{binding.example}</code></p>
        {binding.policies.map(p=><p key={p}>{p} · {catalog.policies[p]?.[language]}</p>)}
      </div>)}
      {spec.paths.map(p=><p key={p.key}>{p.count} × {p.from}.{p.key} → {p.to}.code · {p.relation}<br/>
        <code>{p.example.join(' → ')}</code></p>)}
      {[...new Set(spec.nodes.filter(n=>n.pin.origin==='graph').map(n=>n.pin.id+' → '+n.pin.tool))].map(link=><p key={link}>{link}</p>)}
      <p>{t('Skill sheet.* chạy trong sandbox. Không ghi dữ liệu ra hệ thống bên ngoài.',
        'Skills named sheet.* run inside the sandbox. No external writes.')}</p>
    </details>
  </>
}

export function Proposal({draft,catalog,submit,busy,save}:{draft:Draft;catalog:Catalog;submit:()=>void;busy:boolean;save?:React.ReactNode}) {
  const {t}=useLanguage()
  const {spec,preview,findings,suggestion}=draft
  const frames=Object.keys(draft.refs).filter(k=>k.startsWith('F')).length
  const actions=Object.keys(draft.refs).filter(k=>k.startsWith('A')).length
  return <div className="lr-proposal">
    <div className="lr-kicker"><GitBranch/>{draft.graph} · {t('Bản nháp','Draft')} {draft.version}
      {frames>0 && <span>· {frames} {t('khung hình','frames')}</span>}
      {actions>0 && <span>· {t('Nhật ký bảng','Sheet log')}</span>}
    </div>
    <h1>{suggestion.title || (suggestion.state==='unsupported'?t('Ngoài phạm vi thử nghiệm','Outside this sandbox'):t('Cần bạn xác nhận','One detail to clarify'))}</h1>
    {!spec && <p>{suggestion.reply}</p>}
    {findings.observations.length+findings.unclear.length>0 && <details className="lr-findings" open={!spec}>
      <summary>{t('PA đã thấy gì trong video?','What did the assistant see?')}</summary>
      {findings.observations.map((obs,i)=><p key={i}><b>{obs.evidence.map(k=>k+(draft.refs[k]?.ms!==undefined?' · '+stamp(draft.refs[k].ms!):'')).join(' / ')}</b> {obs.fact}</p>)}
      {findings.unclear.map((fact,i)=><p key={i}>{t('Chưa rõ trong video','Unclear in video')} · {fact}</p>)}
    </details>}
    {spec && preview && <>
      <Plan spec={spec} draft={draft} catalog={catalog}/>
      <h2>{t('Xem trước','Preview')} · {preview.rows.length} {t('dòng','rows')}</h2>
      <Grid data={preview}/>
      <div className="lr-submit"><span>{t('Query sẽ mở dự án mới với các bước đã xác nhận. Video không được chuyển sang dự án.',
        'Query opens a new project with the confirmed steps. The video stays out of the project.')}</span>
        <button disabled={busy} className={save?'lr-subtle':'lr-primary'} onClick={submit}>{t('Tạo workflow','Create workflow')}<ArrowRight/></button>
        {save}
      </div>
    </>}
  </div>
}

export const phases={
  CONFIRM:['Xác nhận nhiệm vụ','Confirm task','CONFIRM'], PROPOSE:['Dựng workflow','Build workflow','PROPOSE'],
  BUILD:['Kiểm thử hai bộ dữ liệu','Test both batches','TEST'],TESTED:['Duyệt bản thử','Approve test release','APPROVE'],
  APPROVED:['Áp dụng trong sandbox','Apply to sandbox','APPLY'],
} as const

export function Review({job,catalog,busy,advance,run,edit,selection,selectResult,hideGate}:{job:Workflow;catalog:Catalog;busy:boolean;hideGate?:boolean;
  selection:{batch:Batch;edit?:Edit};selectResult:(next:{batch:Batch;edit?:Edit})=>void;
  advance:(action:string)=>void;run:(batch:Batch,change?:Edit)=>void;edit?:()=>void}) {
  const {t}=useLanguage()
  const {batch,edit:custom}=selection
  const enter=(edit?:Edit)=>selectResult({batch,edit})
  const active=job.phase==='APPLIED'
  const action=job.phase!=='APPLIED'&&job.phase!=='BLOCKED'?phases[job.phase]:undefined
  const rows=job.report?.[batch==='sample'?'rows':'changed']??[]
  const result=job.result?.code===batch&&JSON.stringify(job.result.edit)===JSON.stringify(custom)?job.result:null
  const input=job.report?.inputs[batch]??catalog.tables[job.spec.program.source]
  const numeric=Object.keys(input.fields).filter(k=>input.fields[k]==='number')
  function setField(code:string,field:string){
    enter({code,field,value:Number(input.rows.find(row=>row.code===code)?.[field])})
  }
  const valid=!custom||Number.isSafeInteger(custom.value)&&custom.value>=0&&custom.value<=999999999999
  return <div className="lr-review">
    <div className="lr-kicker"><ShieldCheck/>{t('Duyệt tại Factory','Factory review')} · {job.phase}</div>
    <h1>{job.trace.title}</h1>
    <div className="lr-bar">
      {action && !hideGate && <button className="lr-primary" disabled={busy} onClick={()=>advance(action[2])}>{t(action[0],action[1])}<ChevronRight/></button>}
      {active&&<b className="lr-pass"><CheckCircle2/>{t('Đang dùng trong sandbox','Active in sandbox')}</b>}
      {edit&&<button disabled={busy} onClick={edit}><RotateCcw/>{t('Xem bản nháp','View draft')}</button>}
    </div>
    <details className="lr-findings" open={!job.report}>
      <summary><FileCheck2/>{job.events.length}/10 {t('đầu ra của Factory','Factory artifacts')} · {job.spec.digest.slice(0,10)}</summary>
      <div className="lr-artifacts">{job.events.map(e=><span key={e.role}><Check/>{e.role} · {e.artifact}</span>)}</div>
    </details>
    {job.report && <>
      <h2 className={job.report.passed?'lr-pass':''}><ShieldCheck/>{job.report.passed?t('Đạt kiểm thử','Tests passed'):t('Cần sửa quy trình','Workflow blocked')}</h2>
      <p className="lr-small">{t('Đã kiểm tra liên kết skill, phát lại, thay số liệu và thứ tự dòng, cấu trúc cột và giới hạn ghi.',
        'Checked skill bindings, replay, changed values and order, output schema and write scope.')}</p>
      <div className="lr-bar">
        <label className="lr-choice">{t('Dữ liệu','Data')}<select disabled={busy} value={batch} onChange={e=>selectResult({batch:e.target.value as Batch})}>
          <option value="changed">{t('Lượt mới','Changed batch')}</option><option value="sample">{t('Mẫu ban đầu','Original sample')}</option>
        </select></label>
        {numeric.length>0&&<button disabled={busy} onClick={()=>custom?enter(undefined):setField(String(input.rows[0].code),numeric[0])}>
          {custom?t('Bỏ thay đổi','Reset input'):t('Thử đổi một ô','Change one cell')}</button>}
        <button className="lr-primary" disabled={busy||!job.report.passed||!valid} onClick={()=>run(batch,custom)}><Play/>
          {active?t('Chạy và ghi bảng mẫu','Run and store result'):t('Chạy thử','Preview run')}</button>
      </div>
      {custom&&<fieldset className="lr-config" disabled={busy}>
        <label>{t('Mã dòng','Row code')}<select value={custom.code} onChange={e=>setField(e.target.value,custom.field)}>
          {input.rows.map(row=><option key={row.code}>{row.code}</option>)}</select></label>
        <label>{t('Cột số','Numeric column')}<select value={custom.field} onChange={e=>setField(custom.code,e.target.value)}>
          {numeric.map(k=><option key={k}>{k}</option>)}</select></label>
        <label>{t('Giá trị mới','New value')}<input type="number" min={0} max={999999999999} step={1} value={Number.isNaN(custom.value)?'':custom.value}
          onChange={e=>enter({...custom,value:e.target.valueAsNumber})}/></label>
      </fieldset>}
      {custom&&!result?<p role="status">{valid?t('Chạy để kiểm tra giá trị vừa sửa. Bảng nguồn sẽ giữ nguyên.',
        'Run to test this change. The source stays unchanged.'):t('Nhập số nguyên không âm, tối đa 12 chữ số.','Use a nonnegative integer up to 12 digits.')}</p>:<>
        <TraceLink run={result?.traceRun}/>
        <p role="status">{result?.receipt?<span className="lr-pass"><CheckCircle2/>{result.repeat?t('Đã có kết quả','Existing result'):t('Đã ghi bảng mẫu','Saved to sandbox')} · {result.receipt.slice(0,8)}</span>:
          result?t('Đã chạy thử, chưa lưu.','Preview completed. Nothing saved.'):t('Kết quả kiểm thử','Test result')} · {(result?.rows??rows).length} {t('dòng','rows')}</p>
        <Grid data={{fields:job.spec.columns,rows:result?.rows??rows}}/>
      </>}
      <details><summary>{t('Xem dữ liệu đầu vào của lượt này','View input for this batch')}</summary>
        <Grid data={custom&&valid?{fields:input.fields,rows:input.rows.map(row=>row.code===custom.code?{...row,[custom.field]:custom.value}:row)}:input}/></details>
    </>}
    <Plan spec={job.spec} catalog={catalog}/>
  </div>
}
