import {useEffect,useRef,useState} from 'react'
import {GitBranch, LoaderCircle, MessageSquareText, Sparkles} from 'lucide-react'
import {useLanguage} from '../../language'
import {SharedAssistant} from '../../SharedAssistant'
import {PipButton,AssistantDrawer} from '../../assistant/AssistantDrawer'
import {draftCanvas} from '../../assistant/agents'
import {Dictation,ReadAloud} from './Voice'
import {VoiceIssue, VoiceTranscript} from './DialogueView'
import type {Snapshot} from './browserBridge'
import type {Teaching} from './session'

export function Assistant({studio:s,extension,compact=false}:{studio:Teaching;extension?:Snapshot;compact?:boolean}){
  const {t,language}=useLanguage()
  const [open,show]=useState(false)
  const {mode,job,draft,catalog}=s
  if(s.recording||mode==='journal'&&s.log.active)return <aside className="lr-assistant" aria-label={t('Trợ lý cá nhân','Personal Assistant')}>
    <header><span className="lr-star"><Sparkles/></span><div><b>{t('Trợ lý cá nhân','Personal Assistant')}</b><small><i/>{s.voice.connected?t('Đã kết nối','Connected'):t('Sẵn sàng','Ready')}</small></div></header>
    <RecordingDetails studio={s}/>
  </aside>
  const section=mode==='browser'?(extension?extension.phase+' · '+extension.steps.length+' '+t('bước','steps')
    :t('Chưa kết nối tiện ích','Extension disconnected')):
    mode==='review'&&job?'Factory · '+job.phase:mode==='proposal'&&draft?t('Bản nháp ','Draft ')+draft.version:
      mode==='catalog'?t('Nguồn và skill','Sources and skills'):'Skill Recorder'
  const props={
    view:{page:mode,section,draft:draft?{id:draft.id,version:draft.version}:null,
      job:job?{id:job.id,version:job.version}:null,...(mode==='review'?s.selection:{})},
    context:section,disabled:s.busy,draft:mode==='proposal'?draft:null,
    intro:mode==='browser'?t('Bạn muốn tự động điền ô nào?','What would you like to fill in?'):undefined,
  }
  if(compact)return <>
    <PipButton open={()=>show(true)}/>
    {open&&<AssistantDrawer {...props} close={()=>show(false)}
      adopt={next=>location.assign(draftCanvas(language,next))}/>}
  </>
  return <aside className="lr-assistant" aria-label={t('Trợ lý cá nhân','Personal Assistant')}>
    <SharedAssistant {...props} lock={s.lockChat} adopt={s.adopt}
      extra={mode==='home'?<button className="sol-link" disabled={s.busy} onClick={()=>s.go('catalog')}>
        <GitBranch/>{Object.keys(catalog.tables).length} {t('bảng','tables')} · {catalog.paths.length} {t('đường ghép','joins')} · {Object.keys(catalog.skills).length} skill</button>:undefined}/>
  </aside>
}

export function RecordingDetails({studio:s,inline=false}:{studio:Teaching;inline?:boolean}){
  const {t}=useLanguage()
  const {mode,text,write,guide,voice,busy}=s
  const feed=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const notes=mode==='evidence'
  let start=t('Mình đang chờ bạn làm mẫu. Khi xong, bấm Dừng ghi để xem lại trước khi chia sẻ.',
    'I’ll wait while you demonstrate. Stop recording to review before sharing.')
  if(mode==='journal')start=t('Nhật ký được giữ trong tab này. Chọn bước muốn chia sẻ khi bạn đã sẵn sàng.',
    'Your journal stays in this tab. Choose what to share when ready.')
  if(notes)start=t('Xem lại ghi chú và chọn phần bạn muốn chia sẻ.','Review your notes and choose what to share.')
  if(voice.screen.watching&&mode==='record')start=t('Mình chờ thao tác trên tab hay cửa sổ bạn chọn.','I’ll wait for actions on the shared tab or window.')
  if(voice.screen.shared&&notes)start=t('Phiên trực tiếp đã kết thúc. Bạn xem lại trước khi gửi phân tích nhé.',
    'Live sharing has ended. Review the recording before analysis.')
  const intro=guide?.text??start
  useEffect(()=>{if(feed.current)feed.current.scrollTop=feed.current.scrollHeight},[mode,s.pending,guide?.text,voice.lines,voice.choice])
  const showFeed=!inline||!!guide||voice.lines.length>0||(notes&&!!voice.issue)||s.pending==='interpret'
  return <>
    {showFeed&&<div className="lr-chat" role="log" ref={feed} tabIndex={0}>
      {(!inline||guide)&&!voice.enabled&&!voice.lines.length&&<div className="lr-response"><p>{intro}</p>
        <ReadAloud text={intro} disabled={busy&&mode!=='record'}/></div>}
      {s.recording&&<VoiceTranscript voice={voice} review={notes}/>}
      {notes&&<VoiceIssue voice={voice}/>}
      {guide&&(voice.enabled||!!voice.lines.length)&&<p className="lr-guide">{guide.text}</p>}
      {guide&&<div className="lr-prompts">{guide.answers.map(choice=>
        <button key={choice.label} disabled={s.book.busy} onClick={choice.apply}>{choice.label}</button>)}</div>}
      {s.pending==='interpret'&&<p role="status"><LoaderCircle/>{t('Đang đọc bằng chứng và tra graph…','Checking evidence and graph…')}</p>}
    </div>}
    {notes&&<footer className="lr-notes">
      <form onSubmit={e=>e.preventDefault()}>
        <textarea ref={input} id="lr-message" rows={voice.lines.length?5:2} disabled={busy} maxLength={900}
          aria-label={t('Ghi chú kèm bản ghi','Recording note')} placeholder={t('Thêm ghi chú nếu cần…','Optional note…')}
          value={text} onChange={e=>write(e.target.value)}/>
        <div><Dictation disabled={busy} insert={words=>{write((text+' '+words).trim().slice(0,900));input.current?.focus()}}/>
          <span className="lr-small"><MessageSquareText/>{t('Gửi cùng bản ghi','Included with evidence')}</span></div>
      </form>
      {!inline&&<small>{t('Chỉ gửi dữ liệu giả lập cho OpenAI.','Send only synthetic data to OpenAI.')}</small>}
    </footer>}
  </>
}
