import { useEffect, useState } from 'react'
import { ArrowLeft, LockKeyhole } from 'lucide-react'
import { useLanguage } from '../language'
import { SheetTable } from './Review'
import type { Row, Source } from './types'
import '../office.css'
import '../shell.css'
import './editor.css'
import './sampleSheet.css'

type Snapshot = {at:number; rows:(Omit<Row,'sources'> & {sources:(Source & {detail:string})[]})[]}

function Preview() {
  const {t} = useLanguage()
  const [data,load] = useState<Snapshot>()
  const [failed,fail] = useState(false)
  const reference = new URLSearchParams(location.search).get('source')
  const title = t('Theo dõi nhà cung cấp','Supplier status')
  useEffect(()=>{ document.title = title + ' · ATOMS' },[title])
  useEffect(()=>{
    const controller = new AbortController()
    fetch('/supplier-status-test.json',{credentials:'omit',signal:controller.signal})
      .then(response=>{
        if (!response.ok) throw new Error('Sheet unavailable')
        return response.json()
      })
      .then(load).catch(()=>{if (!controller.signal.aborted) fail(true)})
    return ()=>controller.abort()
  },[])
  if (failed) return <div className="sd-pad" role="alert">
    {t('Không tải được bảng.','Could not load the sheet.')}
    <button className="sd-alt" onClick={()=>location.reload()}>{t('Thử lại','Retry')}</button>
  </div>
  if (!data) return <div className="sd-pad" role="status">{t('Đang tải bảng…','Loading sheet…')}</div>
  if (reference) {
    const source = data.rows.flatMap(row=>row.sources).find(item=>item.id===reference)
    return <article className="sd-pad">
      <a href="/supplier-status-test"><ArrowLeft/> {t('Về bảng','Back to sheet')}</a>
      {source ? <>
        <h2>{source.system} · {source.id}</h2>
        <p>{source.summary}</p>
        {source.detail!==source.summary && <p>{source.detail}</p>}
      </> : <p>{t('Không tìm thấy nguồn.','Source not found.')}</p>}
    </article>
  }
  return <SheetTable state={data} label={t('Chạy thử','Preview')} sample/>
}

export function SampleSheet() {
  return <div className="studio sd-window">
    <main className="supplier-dialog sd-sheet sd-standalone">
      <Preview/>
      <ReadOnly/>
    </main>
  </div>
}

function ReadOnly() {
  const {t}=useLanguage()
  return <footer><span><LockKeyhole/>{t('Chỉ đọc','Read only')}</span>ATOMS · Supplier Status Tracker</footer>
}
