import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, Check, CircleHelp, Mic, Plus, Sparkles, Volume2, X } from 'lucide-react'
import { Wordmark } from '../Brand'
import { LanguageProvider, useLanguage } from '../language'
import { Desk } from './Desk'
import { Practice } from './Practice'
import { Dictation, ReadAloud } from './learn/Voice'
import {
  fallback, labels, prompts, readTrace, request, sample, type Action, type Context,
  type Job, type Source, type Step, type Suggestion, type Trace,
} from './flow'
import './recorder.css'

type Message = {sent: string; answer: string; by: string}
function RecorderPage({embedded=false}:{embedded?:boolean}) {
  const {vi, t, language, setLanguage} = useLanguage()
  const [context, setContext] = useState<Context>()
  const [desk, showDesk] = useState(false)
  const [trace, setTrace] = useState<Trace>({actions:[],source:'practice',title:''})
  const [paused, freeze] = useState(false)
  const [replay, play] = useState(false)
  const [draft, write] = useState('')
  const [history, messages] = useState<Message[]>([])
  const [voice, mock] = useState(false)
  const [live, connect] = useState(true)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [advising, think] = useState(false)
  const [stale, staleState] = useState(false)
  const [confirm, ask] = useState(false)
  const lock = useRef(false)
  const revision = useRef(0)
  const feed = useRef<HTMLDivElement>(null)
  const prompt = useRef<HTMLTextAreaElement>(null)
  const workspace = useRef<HTMLDivElement>(null)
  const job = context?.job
  const order = context?.orders.find(o=>o.code==='PO-010')
  const example = context?.orders.find(o=>o.billed>o.amount)
  const difference = example && (example.billed-example.amount).toLocaleString(vi?'vi-VN':'en-US')
  const state = readTrace(trace.actions)
  const step: Step = desk && job ? job.report?.passed?'run':'factory' : state.step
  const question = step==='sign' || step==='scope'
  const coach = prompts[step][vi?0:1]
  const playing = replay && !paused
  const blocked = busy || paused || replay || stale

  async function load(hasHandoff:boolean) {
    try {
      const value = await request<Context>('context')
      setContext(value)
      showDesk(!!value.job && !hasHandoff)
      if (value.job && !hasHandoff) setTrace(value.job.trace)
      staleState(false)
      fail('')
    } catch { fail(t('Chưa kết nối được server test.','Test server is unavailable.')) }
  }
  useEffect(()=>{
    let hasHandoff=false
    try {
      const handoff = sessionStorage.getItem('atoms.recorder.handoff')
      if (handoff) {
        hasHandoff=true
        write(handoff)
        sessionStorage.removeItem('atoms.recorder.handoff')
      }
    } catch { /* storage is optional */ }
    void load(hasHandoff)
  },[])
  useEffect(()=>{
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  },[step, history, advising, paused, voice, language, job?.phase])
  useEffect(()=>{
    if (window.innerWidth <= 820 && question && !paused) {
      document.getElementById('rec-question')?.scrollIntoView({block:'center'})
    }
  },[question, step, paused])
  useEffect(()=>{
    if (!playing) return
    const timer = setTimeout(()=>{
      const cursor = trace.actions.filter(a=>sample.includes(a)).length
      const next = sample[cursor]
      if (next) setTrace(old=>({...old,actions:[...old.actions,next]}))
      if (!next || cursor+1>=sample.length) play(false)
    },450)
    return ()=>clearTimeout(timer)
  },[playing,trace.actions])
  useEffect(()=>()=>{window.speechSynthesis?.cancel()},[])

  function change(patch:Partial<Trace>) {
    revision.current++
    setTrace(old=>({...old,...patch}))
    fail('')
  }
  function act(a:Action) {
    if (blocked) return
    if (trace.actions.length>=64) {
      fail(t('Bản ghi có 64 thao tác. Hoàn tác hoặc bắt đầu bản mới.','64 steps recorded. Undo a step or start again.'))
      return
    }
    change({actions:[...trace.actions,a]})
  }
  function start(source:Source) {
    if (busy || stale) return
    revision.current++
    freeze(false)
    play(source!=='practice')
    showDesk(false)
    const actions:Action[] = ['open']
    if (state.sign) actions.push(state.sign)
    if (state.scope) actions.push(state.scope)
    setTrace({actions,source,title:t('Đối soát hóa đơn','Invoice reconciliation')})
    fail('')
    if (window.innerWidth <= 820) workspace.current?.scrollIntoView()
  }
  function reset() {
    ask(false)
    revision.current++
    write('')
    messages([])
    mock(false)
    freeze(false)
    play(false)
    showDesk(false)
    setTrace({actions:[],source:'practice',title:''})
    fail('')
    window.speechSynthesis?.cancel()
  }
  async function update(path:string, fields:object) {
    if (lock.current || stale) return
    lock.current=true
    wait(true)
    fail('')
    try {
      const next = await request<Job>(path,{...fields,job_id:job?.id??null,version:job?.version??0})
      setContext(c=>c && {...c, job:next})
      setTrace(next.trace)
      showDesk(true)
      if (path==='propose') workspace.current?.scrollIntoView()
    } catch (err) {
      if (err instanceof Error && err.message==='409') staleState(true)
      else fail(t('Không lưu được bước này. Hãy kiểm tra bản ghi và thử lại.','Could not save this step. Check the recording and retry.'))
    } finally {
      lock.current=false
      wait(false)
    }
  }
  async function send() {
    const text = draft.trim()
    if (!text || lock.current || blocked) return
    const current = revision.current
    lock.current = true
    const ai = live
    think(ai)
    wait(true)
    write('')
    const index = history.length
    messages(h=>[...h,{sent:text,answer:'',by:''}])
    let answer:Suggestion
    let by=t('Quy tắc cục bộ','Local rules')
    try {
      if (ai) {
        answer = await request<Suggestion>('turn',{locale:language,text,step,live:true,actions:trace.actions,
          recent: history.slice(-3).map(m=>m.sent)},AbortSignal.timeout(32000))
        by=answer.model??'Sol'
      } else answer=fallback(text,step,vi)
    } catch {
      by=t('Sol chưa phản hồi · Cục bộ','Sol unavailable · Local')
      answer=fallback(text,step,vi)
    } finally {
      think(false)
      lock.current=false
      wait(false)
    }
    if (revision.current!==current) return
    messages(h=>h.map((m,i)=>i===index ? {...m,answer:answer.reply,by} : m))
    if (!desk && (answer.sign || answer.scope)) {
      const additions:Action[]=[]
      if (answer.sign && state.sign!==answer.sign) additions.push(answer.sign)
      if (answer.scope && state.scope!==answer.scope) additions.push(answer.scope)
      if (additions.length) {
        if (trace.actions.length+additions.length>64) {
          fail(t('Đã đầy bản ghi. Hoàn tác trước khi thay đổi.','Recording full. Undo before changing the rule.'))
          return
        }
        change({actions:[...trace.actions,...additions]})
      }
    }
  }

  const mockLines = step==='sign' ? [t('Hóa đơn trừ PO, chỉ giữ các dòng có vấn đề.','Invoice minus PO, exceptions only.'),t('Lấy PO trừ hóa đơn.','PO minus invoice.')] :
    [t('Giữ tất cả các dòng.','Keep all rows.'),t('Chỉ xem ngoại lệ.','Only exceptions.'),t('Tại sao PO-008 cần kiểm tra?','Why review PO-008?')]
  function speak() {
    const local = window.speechSynthesis?.getVoices().find(v=>v.localService && v.lang.toLowerCase().startsWith(language))
    if (local) {
      const speech = new SpeechSynthesisUtterance(question ? coach : history.at(-1)?.answer || coach)
      speech.voice=local
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(speech)
    } else mock(true)
  }

  const Layout = embedded ? 'div' : 'main'
  return <div className="rec-app">
    {embedded?<div className="rec-nav">
      <a href={'/?view=recorder&lang='+language}><ArrowLeft/>Skill Recorder</a>
      <button disabled={busy} onClick={()=>ask(true)}><Plus/>{t('Ghi mới','New recording')}</button>
    </div>:<header className="rec-nav">
      <a href={'/?view=agents&lang='+language}><Wordmark/></a>
      <a href={'/?view=recorder&lang='+language}><strong>Skill Recorder</strong></a>
      <div className="rec-buttons"><a href={'/?view=agents&lang='+language}><ArrowLeft/>{t('Agent','Agents')}</a>
        <button onClick={()=>setLanguage(vi?'en':'vi')} aria-label={vi?'English':'Tiếng Việt'}>{vi?'EN':'VI'}</button>
        <button disabled={busy} onClick={()=>ask(true)}><Plus/>{t('Ghi mới','New recording')}</button></div>
    </header>}
    {confirm && <div className="rec-banner" role="alert">{t('Bỏ thao tác và trò chuyện đang mở? Bàn đã dựng vẫn còn đến khi bạn tạo nháp khác.',
      'Clear these actions and messages? The existing desk remains until you create a different draft.')}
      <button onClick={reset}>{t('Bắt đầu lại','Start over')}</button><button onClick={()=>ask(false)}>{t('Hủy','Cancel')}</button></div>}
    {(error || stale) && <div className="rec-banner" role="alert">{stale?t('Bản nháp đã thay đổi ở phiên khác.','Another session changed this draft.'):error}
      <button onClick={()=>location.reload()}>{t('Tải lại','Reload')}</button></div>}
    {context && order ? <Layout className="rec-layout">
      <div className="rec-work" ref={workspace}>
        {desk && job ? <Desk job={job} orders={context.orders} busy={busy||stale}
          advance={action=>void update('advance',{action})} run={(code,billed)=>void update('run',{code,billed})}
          edit={()=>{showDesk(false); change(job.trace)}}/> :
          <Practice trace={trace} order={order} busy={busy||stale} act={act} change={change} start={start} playing={playing} paused={paused}
            pause={()=>freeze(!paused)} build={()=>void update('propose',{trace})}/>}
        {job && !desk && <button disabled={busy} onClick={()=>{play(false);freeze(false);setTrace(job.trace);showDesk(true)}}>{t('Mở lại phiên Factory','Reopen Factory session')}</button>}
        <details className="rec-policy"><summary><CircleHelp/> DC-04 · {t('Quy định đối chiếu ba bên','Three-way match policy')}</summary>
          <p>{context.policy[language]}</p></details>
      </div>

      <aside className="rec-chat" aria-label={t('Trợ lý cá nhân','Personal assistant')}>
        <div className="rec-chat-head"><span className="rec-orb"><Sparkles/></span>
          <div><h2>{t('Trợ lý cá nhân','Personal assistant')}</h2><small>{t('Dữ liệu mô phỏng','Synthetic data')}</small></div>
          <button aria-pressed={live} disabled={busy} onClick={()=>connect(!live)} title={t('Chuyển giữa AI và cục bộ','Switch between AI and local mode')}>
            {live?'Sol · LIVE':t('Cục bộ','Local')}</button>
        </div>
        <div className="rec-chat-feed" ref={feed} role="log" aria-live="polite">
          {history.map((m,i)=><div key={i}>
            <p className="rec-sent">{m.sent}</p>{m.answer && <><small>{m.by}</small><p className="rec-answer">{m.answer}</p></>}
          </div>)}
          {advising ? <p className="rec-answer">{t('Đang đọc yêu cầu…','Reading your request…')}</p> :
          <div id="rec-question" className="rec-coach">
            <small>{paused ? t('Đã tạm dừng','Paused') : question ? t('Cần bạn xác nhận','Your choice') : t('Hướng dẫn','Guide')}</small>
            {!paused && <p>{coach}</p>}
            {question && !blocked && <div className="rec-choices">
              {(step==='sign' ? ['invoice_minus_po','po_minus_invoice'] as const : ['exceptions','all'] as const).map(option=>
                <button key={option} onClick={()=>act(option)}>
                  {difference&&step==='sign'&&<>{option==='invoice_minus_po'?'+':'−'}{difference} · </>}
                  {labels[option][vi?0:1]}
                </button>)}
            </div>}
            {(state.sign || state.scope) && <div className="rec-answers">
              {[state.sign,state.scope].map(v=>v && <span key={v}><Check/>{labels[v][vi?0:1]}</span>)}
            </div>}
          </div>}
        </div>
        <div className="rec-compose">
          {voice && <div className="rec-voice">
            <button className="rec-dismiss" onClick={()=>mock(false)} aria-label={t('Đóng','Close')}><X/></button>
            <b>{t('Mô phỏng giọng nói','Voice simulation')}</b>
            <p>{t('Chọn lời nói mẫu. Không thu mic.','Select a transcript. No microphone access.')}</p>
            {mockLines.map(line=><button key={line} onClick={()=>{write(line);mock(false);prompt.current?.focus()}}>{line}</button>)}
            <small>{t('TTS mẫu · phụ đề','Mock TTS · captions')}</small>
            <p>{question ? coach : history.at(-1)?.answer || coach}</p>
          </div>}
          <form onSubmit={e=>{e.preventDefault();void send()}}>
            <textarea ref={prompt} rows={2} value={draft} maxLength={550} disabled={blocked} aria-label={t('Nhắn trợ lý','Message assistant')}
              placeholder={t('Hỏi hoặc đổi quy tắc…','Ask or change a rule…')} onChange={e=>write(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/>
            <div className="rec-buttons">
              <button type="button" onClick={()=>mock(!voice)} aria-pressed={voice}><Mic/>{t('Giọng mẫu','Mock voice')}</button>
              {live?<Dictation disabled={blocked||advising} insert={value=>{write(value.slice(0,550));prompt.current?.focus()}}/>:
                <button type="button" onClick={speak} title={t('Đọc bằng giọng máy hoặc hiện phụ đề mẫu','Local speech or sample captions')}><Volume2/></button>}
              <button className="solid" disabled={!draft.trim()||blocked} aria-label={t('Gửi','Send')}><ArrowUp/></button>
            </div>
          </form>
          {live&&<ReadAloud text={(question?coach:history.at(-1)?.answer||coach).slice(0,750)} disabled={blocked||advising}/>}
          <small>{live?t('Gửi lời nhắn mẫu và ngữ cảnh cho Sol. Không nhập dữ liệu thật.','Sample messages and context go to Sol. Use synthetic data only.'):
            t('Trả lời theo quy tắc cục bộ.','Using local rules.')}</small>
        </div>
      </aside>
    </Layout> : !error && <p className="rec-loading">{t('Đang mở sổ mẫu…','Opening practice ledger…')}</p>}
  </div>
}
export function Recorder({embedded=false}:{embedded?:boolean}) {
  if(embedded)return <RecorderPage embedded/>
  return <LanguageProvider><RecorderPage/></LanguageProvider>
}
