import {ArrowLeft, ArrowUpRight, Check, ChevronRight, MessageSquare} from 'lucide-react'
import {useLanguage} from '../../language'
import type {WorkflowBack} from '../../WorkflowLayout'
import {phases,Review} from './Review'
import {describe,nameOf} from './contracts'
import type {RecordingQuery} from './useRecordingQuery'
import './studio.css'
import './work.css'
import './project.css'

function Status({project:p}:{project:RecordingQuery}){
  const {t,language}=useLanguage()
  if(p.error)return <div role="alert">{p.error}
    <button onClick={p.retry}>{t('Thử lại','Retry')}</button>
    <a href={'/?view=recorder&tool=proposal&lang='+language}>Skill Recorder</a>
  </div>
  if(!p.job)return <p role="status">{t('Đang mở dự án Query…','Opening Query project…')}</p>
}

export function RecordingThread({project:p}:{project:RecordingQuery}){
  const {t,language}=useLanguage()
  const {job}=p
  const action=job&&job.phase!=='APPLIED'&&job.phase!=='BLOCKED'?phases[job.phase]:undefined
  const prompts={
    CONFIRM:t('Mình đã nhận các bước từ Skill Recorder. Kiểm tra nguồn, công thức và cột đầu ra trước khi xác nhận nhé.',
      'I received the steps from Skill Recorder. Check the source, formula and output columns before confirming.'),
    PROPOSE:t('Các bước đã có đủ kỹ năng và nguồn dữ liệu mẫu. Dựng workflow này nhé?',
      'All steps have skills and sample data. Ready to build the workflow?'),
    BUILD:t('Đã dựng xong. Mình sẽ thử với dữ liệu gốc và một bộ đã đổi giá trị, thứ tự dòng.',
      'The workflow is built. Test it on the original data and a second batch with changed values and row order.'),
    TESTED:t('Cả hai lần thử đều đạt. Xem kết quả trên bảng rồi duyệt bản này nếu đúng yêu cầu.',
      'Both tests passed. Check the table before approving this version.'),
    APPROVED:t('Đã duyệt. Áp dụng để chạy trên bảng mẫu.', 'Approved. Apply this version to run it in the sandbox.'),
    APPLIED:t('Agent đã sẵn sàng. Có thể đổi một ô trên bảng rồi chạy lại.', 'Your agent is ready. Try changing a cell and running it again.'),
    BLOCKED:t('Kiểm thử chưa đạt. Mở lại bản ghi để điều chỉnh.', 'Tests failed. Revisit the recording to adjust it.'),
  }
  return <div className="recording-thread conversation" role="log" aria-label={t('Cuộc trò chuyện trong Query','Query conversation')}>
    <p className="recording-brief">{p.brief}</p>
    <Status project={p}/>
    {job&&<>
      <strong>Query</strong>
      <p aria-live="polite">{prompts[job.phase]}</p>
      <ol>{job.spec.nodes.map((step,i)=><li key={i}><Check size={15}/>
        <span><b>{nameOf(t,step.skill)}</b> · {describe(step,t)}</span></li>)}</ol>
      {action&&<button className="primary" disabled={p.busy||!!p.error} onClick={()=>p.advance(action[2])}>
        {t(action[0],action[1])}<ChevronRight size={16}/></button>}
      {job.phase==='APPLIED'&&job.factory&&<a className="primary" href={'/?view=workspace&lang='+language+'&recording='+job.id}>
        {t('Chạy trong Workspace','Run in Workspace')}<ArrowUpRight size={16}/></a>}
      <a href={'/?view=recorder&tool=proposal&lang='+language}>{t('Về bản ghi','Back to recording')}</a>
    </>}
  </div>
}

export function RecordingCanvas({project:p,back,openQuery}:{project:RecordingQuery;back:WorkflowBack;openQuery?:()=>void}){
  const {t,language}=useLanguage()
  return <div className="lr-app recording-canvas" data-project={p.id} data-factory-release={p.job?.factory?.release}>
    <header><button onClick={back.go}><ArrowLeft/>{back.short}</button>
      <span>Skill Recorder</span>
      {openQuery&&<button onClick={openQuery}><MessageSquare/>Query</button>}
    </header>
    <div className="lr-content">
      <Status project={p}/>
      {p.job&&p.catalog&&<>
        <Review job={p.job} catalog={p.catalog} advance={p.advance} run={p.run} busy={p.busy||!!p.error}
          hideGate={!openQuery} selection={p.selection} selectResult={p.selectResult}/>
        {p.job.factory&&<details className="lr-provenance recording-proof">
          <summary>{t('Agent đối soát từ Factory','Reconciliation agent from Factory')} · {p.job.factory.release.slice(0,8)}</summary>
          <p>{p.job.query}</p>
          <dl>{[
            [t('Tác vụ tạo agent','Build job'),p.job.factory.job],
            [t('Bản phát hành','Release'),p.job.factory.release],
            [t('Lượt chạy xác minh','Verification run'),p.job.factory.proofRun],
            [t('Kỹ năng','Skills'),p.job.factory.skills.join(' → ')],
            ['SHA-256',p.job.factory.digest],
          ].map(([key,value])=><div key={key}><dt>{key}</dt><dd><code>{value}</code></dd></div>)}</dl>
        </details>}
        {openQuery&&p.job.phase==='APPLIED'&&p.job.factory&&<a href={'/?view=workspace&lang='+language+'&recording='+p.job.id}>
          {t('Chạy trong Workspace','Run in Workspace')}<ArrowUpRight size={16}/></a>}
      </>}
    </div>
  </div>
}
