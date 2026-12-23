import { useEffect, useRef } from 'react'
import { ArrowUp, Check, GitBranch, LoaderCircle, MessageSquareText, Sparkles } from 'lucide-react'
import { useLanguage } from '../../language'
import { Dictation, ReadAloud } from './Voice'
import { VoiceIssue, VoiceTranscript } from './DialogueView'
import type { Teaching } from './session'

export function Assistant({studio:s}:{studio:Teaching}) {
  const {t}=useLanguage()
  const {mode,text,write,guide,recording,editing,interpret,draft,catalog,busy}=s
  const feed=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const pending=s.pending==='interpret'
  const notes=mode==='evidence'
  const voice=s.voice
  const active=editing&&draft
  const lock=busy||mode==='record'||mode==='journal'
  let start=t('Bạn có thể quay cách mình làm việc hoặc mô tả ngay ở đây. Mình sẽ tra nguồn và chọn các bước phù hợp.',
    'Show me how you work, or describe the task here. I’ll check the sources and choose the right steps.')
  if(mode==='browser')start=t('Mở phiếu mẫu ở một tab, ghi cách bạn điền phiếu rồi chọn cột dữ liệu cho từng ô. Mở thêm một phiếu để chạy thử. Bạn xác nhận trước khi agent thao tác.',
    'Record a sample form, then map data columns to the fields. Open another copy to try a run. You approve it before the agent acts.')
  if(mode==='record')start=t('Mình đang chờ bạn làm mẫu. Khi xong, bấm Dừng ghi để xem lại trước khi chia sẻ.',
    'I’ll wait while you demonstrate. Stop recording to review before sharing.')
  if(mode==='journal')start=t('Nhật ký được giữ trong tab này. Khi có việc lặp lại, bạn có thể chọn gửi riêng các bước đó cho mình.',
    'The journal stays in this tab. When a pattern repeats, you can choose to share just those steps.')
  if(notes)start=t('Mình chưa nhận bản ghi. Nếu có ngoại lệ khó nhìn thấy, bạn có thể gõ hoặc nói thêm ở dưới rồi bấm Phân tích bản ghi.',
    'I haven’t received the recording yet. Add a typed or spoken note for anything hard to see, then select Analyze recording.')
  if(mode==='review'&&!active)start=t('Bạn đang xem kết quả của một quy trình đã tạo. Nếu gửi yêu cầu mới, mình sẽ lập bản nháp riêng.',
    'You are reviewing an existing workflow. A new message will start a separate draft.')
  if(voice.screen.watching&&mode==='record')start=t('Mình chờ thao tác trên tab hay cửa sổ bạn chọn.','I’ll wait for actions on the shared tab or window.')
  if(voice.screen.shared&&notes)start=t('Phiên trực tiếp đã kết thúc. Bạn xem lại trước khi gửi phân tích nhé.',
    'Live sharing has ended. Review the recording before analysis.')
  const intro=guide?.text??start
  useEffect(()=>{if(feed.current)feed.current.scrollTop=feed.current.scrollHeight},[mode,draft,pending,guide?.text,voice.lines,voice.choice])
  function send(value=text) {
    if(!lock&&!recording)void interpret(value)
  }
  return <aside className="lr-assistant" aria-label={t('Trợ lý cá nhân','Personal Assistant')}>
    <header><span className="lr-star"><Sparkles/></span><div><b>Personal Assistant</b><small><i/>{voice.connected?t('Đã kết nối','Connected'):t('Sẵn sàng','Ready')}</small></div></header>
    <div className="lr-chat" role="log" ref={feed} tabIndex={0}>
      {!active && <>
        {!voice.enabled&&!voice.lines.length&&<div className="lr-response"><p>{intro}</p>
          <ReadAloud text={intro} disabled={lock&&mode!=='record'}/></div>}
        {recording&&<VoiceTranscript voice={voice} review={notes}/>}
        {notes&&<VoiceIssue voice={voice}/>}
        {guide&&(voice.enabled||!!voice.lines.length)&&<p className="lr-guide">{guide.text}</p>}
        {guide&&<div className="lr-prompts">{guide.answers.map(choice=>
          <button disabled={s.book.busy} key={choice.label} onClick={choice.apply}>{choice.label}</button>)}</div>}
        {mode==='home'&&<div className="lr-source">
          <GitBranch/><div><b>{t('Đã nối knowledge graph','Knowledge graph connected')}</b>
            <button className="lr-subtle" disabled={busy} onClick={()=>s.go('catalog')}>
              {Object.keys(catalog.tables).length} {t('bảng','tables')} · {catalog.paths.length} {t('đường ghép','joins')} · {Object.keys(catalog.skills).length} skill</button>
          </div>
        </div>}
      </>}
      {active && draft.turns.map((turn,i)=><div key={i}>
        {turn.message?<p className="lr-user">{turn.message}</p>:<p className="lr-shared"><Check/>{t('Đã gửi bản ghi','Recording shared')}</p>}
        <div className="lr-response"><p>{turn.reply}</p>{i===draft.turns.length-1&&<ReadAloud text={turn.reply} disabled={busy}/>}</div>
      </div>)}
      {active&&draft.suggestion.choices.length>0&&<div className="lr-prompts">
        {draft.suggestion.choices.map((choice,i)=><button key={i} disabled={busy} onClick={()=>send(choice)}>{choice}</button>)}
      </div>}
      {pending&&<p role="status"><LoaderCircle className="lr-spin"/>{notes?t('Đang đọc bằng chứng và tra graph…','Checking evidence and graph…'):
        t('Đang kiểm tra các bước…','Checking steps…')}</p>}
    </div>
    {mode!=='record'&&mode!=='journal'&&mode!=='browser'&&<footer>
      <form onSubmit={e=>{e.preventDefault();send()}}>
        <textarea ref={input} id="lr-message" rows={notes&&voice.lines.length?5:2} disabled={lock} maxLength={900} aria-label={notes?t('Ghi chú kèm bản ghi','Recording note'):t('Nhắn trợ lý','Message assistant')}
          placeholder={notes?t('Thêm ghi chú nếu cần…','Optional note…'):t('Nhắn trợ lý…','Message your assistant…')}
          value={text} onChange={e=>write(e.target.value)}
          onKeyDown={e=>{if(!notes&&e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}/>
        <div><Dictation disabled={lock} insert={words=>{write((text+' '+words).trim().slice(0,900));input.current?.focus()}}/>
          {notes?<span className="lr-small"><MessageSquareText/>{t('Gửi cùng bản ghi','Included with evidence')}</span>:
          <button type="submit" className="lr-primary lr-icon" disabled={lock||!text.trim()} aria-label={t('Gửi','Send')}><ArrowUp/></button>}</div>
      </form>
      <small>{t('Chỉ gửi dữ liệu giả lập cho OpenAI.','Send only synthetic data to OpenAI.')}</small>
    </footer>}
  </aside>
}
