import { CircleStop, Pause, Play, Repeat2, Trash2, WandSparkles } from 'lucide-react'
import { useLanguage } from '../../language'
import { nameOf, describe, type Catalog, type Program } from './contracts'
import { WorkbookView } from './WorkbookView'
import type { Workbook } from './workbook'
import type { JournalController } from './journal'

export function JournalView({log,book,catalog,choose}:{log:JournalController;book:Workbook;catalog:Catalog;choose:(p:Program)=>void}) {
  const {t,language}=useLanguage()
  const {journal,groups,active,status}=log
  const paused=journal.status==='paused'
  function finish() {
    if(!active||!book.program.steps.length||book.busy)return
    log.finish(book.program,book.times)
    book.reset()
  }
  return <div className="lr-journal">
    <p className="lr-kicker">{t('Thử nghiệm · Chỉ trong tab này','Experiment · This tab only')}</p>
    <h1>{t('Tìm việc lặp lại','Find repeated tasks')}</h1>
    <p>{t('Bật nhật ký, làm một việc trên bảng bên dưới rồi bấm “Xong một lượt”. Sau hai lượt giống nhau, mình sẽ gợi ý quy trình.',
      'Start the journal, work in the sheet below and choose “Finish round”. After two matching rounds I’ll suggest a workflow.')}</p>
    <div className="lr-bar">
      <button disabled={book.busy} className={active?'':'lr-primary'} onClick={()=>{if(!paused&&!active)book.reset();status(active?'paused':'active')}}>
        {active?<Pause/>:<Play/>}{active?t('Tạm dừng','Pause'):paused?t('Tiếp tục','Resume'):t('Bật nhật ký','Start journal')}</button>
      {(active||paused)&&<button onClick={()=>{book.reset();status('stopped')}}><CircleStop/>{t('Dừng','Stop')}</button>}
      {journal.status!=='idle'&&<button className="lr-subtle" onClick={()=>{book.reset();log.clear()}}><Trash2/>{t('Xóa nhật ký','Erase journal')}</button>}
      <span role="status">{active&&<b className="lr-hot">{t('Đang ghi trên bảng','Logging sheet steps')} · </b>}
        {paused&&<b>{t('Đã tạm dừng','Paused')} · </b>}{journal.episodes.length} {t('lượt đã ghi','rounds logged')}</span>
    </div>
    <p className="lr-small">{t('Chỉ lưu thao tác bảng và thời gian của 40 lượt gần nhất trong tab này. Không quay màn hình, ghi âm hay theo dõi web khác. Tải lại sẽ tạm dừng.',
      'Only sheet steps and times from the latest 40 rounds stay in this tab. No captures, audio or cross-site monitoring. Reloading pauses collection.')}</p>
    {groups.map(group=>{
      const p=group[0].program
      return <article className="lr-suggestion" key={group[0].id}>
        <Repeat2/><div><b>{nameOf(t,p.source)} · {group.length} {t('lượt giống nhau','matching rounds')}</b>
          <p>{p.steps.map(step=>describe(step,t)).join(' → ')}</p></div>
        <button onClick={()=>{status('stopped');choose(p)}}><WandSparkles/>{t('Xem lại trước khi gửi','Review before sending')}</button></article>
    })}
    {(active||paused) && <>
      <WorkbookView book={book} catalog={catalog} disabled={!active}/>
      <div className="lr-end"><span className="lr-small" aria-live="polite">
        {book.times.length>0 && t('Vừa ghi','Last step')+' · '+new Date(book.times.at(-1)!).toLocaleTimeString(language)
          +' · '+describe(book.program.steps.at(-1)!,t)}
      </span><button className="lr-primary" disabled={!active||!book.program.steps.length||book.busy} onClick={finish}>
        {t('Xong một lượt','Finish round')}</button></div>
    </>}
    {journal.episodes.length>0 && <details><summary>{t('Nhật ký thao tác','Activity journal')}</summary>
      {[...journal.episodes].reverse().map(e=><div key={e.id} className="lr-history">
        <b>{nameOf(t,e.program.source)} · {new Date(e.time).toLocaleTimeString(language)}</b>
        {e.program.steps.map((step,i)=><p key={i}>
          <time>{e.times?.[i]&&new Date(e.times[i]).toLocaleTimeString(language)}</time> · {nameOf(t,step.skill)} · {describe(step,t)}</p>)}
      </div>)}
    </details>}
  </div>
}
