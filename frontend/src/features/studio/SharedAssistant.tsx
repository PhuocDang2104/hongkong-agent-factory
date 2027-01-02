import {useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode} from 'react'
import {ArrowUp, ArrowUpRight, Check, ChevronDown, History, MessageCircle, MessageCircleDashed, Plus, Sparkles, Square, Trash2, X} from 'lucide-react'
import {useLanguage} from './language'
import {recorderEnabled,recorderWorkspaceEnabled} from './deployment'
import {Pip} from './recorder/workspace/Pip'
import {draftCanvas,home} from './assistant/agents'
import {ProjectBrief} from './assistant/ProjectBrief'
import {ExecutionLibrary} from './assistant/ExecutionAgent'
import {Attach, Decisions, ReferenceBar, TurnFiles} from './assistant/Intake'
import {projectUrl,takeStarter,type PipRequest} from './assistant/queryProject'
import type {PromptDrafts} from './assistant/promptDrafts'
import {ChatReply} from './ChatReply'
import type {Bank} from './bank'
import {messageLimit, useConversation, type AppView, type ChatTurn} from './conversation'
import {explain} from './assistant/workflow'
import {nameOf, sameRevision, type Draft, type Revision} from './recorder/learn/contracts'
import {Dictation, ReadAloud} from './recorder/learn/Voice'
import {agentGuide, describeView, type AgentView} from './agentGuide'
import {dismissDialog} from './factoryMotion'
import './shared-assistant.css'

type Talk=ReturnType<typeof useConversation>
type HomeParts={drafts?:PromptDrafts;greeting?:ReactNode;shortcuts:ReactNode;recent:ReactNode;tools:ReactNode;resume?:{draft:Revision;href:string;saved:boolean}
  createAgent?:(project:PipRequest)=>void
  pip?:(mode:'suggestions'|'welcome'|'chat',draft?:string)=>ReactNode
  suggestions?:(compose:(prompt:string)=>boolean,busy:boolean)=>ReactNode}
type Props={view:AppView;context:string;adopt:(draft:Draft)=>void;disabled?:boolean;hub?:HomeParts
  lock?:(busy:boolean)=>void;extra?:ReactNode;draft?:Draft|null;intro?:string;close?:()=>void;bank?:Bank}

function Controls({chat,idle}:{chat:Talk;idle:boolean}){
  const {t}=useLanguage()
  const [open,show]=useState(false)
  const {lib,busy}=chat
  const history=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const menuId=useId()
  const label=t('Lịch sử trò chuyện','Chat history')
  const title=(thread:Talk['thread'])=>thread.turns[0]?.user||t('Yêu cầu chưa gửi','Unsent prompt')
  useEffect(()=>{
    if(!open)return
    function outside(e:Event){
      if(!history.current?.contains(e.target as Node))show(false)
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
    }
  },[open])
  function close(){
    show(false)
    trigger.current?.focus({preventScroll:true})
  }
  function navigate(e:KeyboardEvent<HTMLDivElement>){
    if(e.key==='Escape'&&open){
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    const {key}=e
    if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return
    e.preventDefault()
    show(true)
    const root=e.currentTarget
    requestAnimationFrame(()=>{
      const items=Array.from(root.querySelectorAll<HTMLButtonElement>('button[aria-current]:enabled'))
      if(!items.length)return
      const current=items.indexOf(document.activeElement as HTMLButtonElement)
      if(key==='Home')items[0].focus()
      else if(key==='End')items.at(-1)?.focus()
      else if(key==='ArrowUp')items[current<=0?items.length-1:current-1].focus()
      else items[(current+1)%items.length]?.focus()
    })
  }
  return <div className="pip-chat-controls">
    <div className="pip-chat-row">
      <div className="pip-chat-history" ref={history} onKeyDown={navigate}>
        <button type="button" ref={trigger} className="pip-chat-current" disabled={busy} aria-label={label} title={label}
          aria-expanded={open} aria-controls={open?menuId:undefined} onClick={()=>show(!open)}
          aria-describedby={chat.turns.length?menuId+'-current':undefined}>
          <History/><span id={menuId+'-current'}>{chat.turns.length?title(chat.thread):label}</span><ChevronDown/>
        </button>
        {open&&<div className="pip-chat-history-menu" id={menuId} role="group" aria-label={label}>
          <strong>{label}</strong>
          {lib.threads.filter(thread=>thread.turns.length||chat.draftFor(thread)).map((thread,index)=>{
            const current=thread.id===lib.selected
            const Icon=thread.turns.length?MessageCircle:MessageCircleDashed
            const preview=chat.draftFor(thread)?t('Bản nháp','Draft'):thread.turns.at(-1)?.reply.trim().slice(0,160).replace(/^#+\s*|\*\*|__|`/g,'')
            const previewId=menuId+'-preview-'+index
            return <button type="button" key={thread.id} disabled={busy} aria-current={current}
              aria-label={title(thread)} aria-describedby={preview?previewId:undefined}
              title={title(thread)} onClick={()=>{close();if(!current)chat.choose(thread.id)}}>
              <Icon/><span>{title(thread)}{preview&&<small id={previewId}>{preview}</small>}</span>
              {current&&<Check/>}
            </button>
          })}
          <small className="pip-retention">{t('Chat chưa tạo agent sẽ tự xóa sau 7 ngày không hoạt động.',
            'Unfinished chats expire after 7 days of inactivity.')}</small>
          {!!chat.turns.length&&<button type="button" className="pip-chat-delete" disabled={busy}
            onClick={()=>{close();chat.discard()}}><Trash2/>{t('Xóa cuộc trò chuyện','Delete chat')}</button>}
          {!!lib.notes.length&&<section className="pip-chat-notes">
            <strong>{t('Những điều bạn đã lưu','Saved preferences')}</strong>
            {lib.notes.map(note=><div className="pip-chat-row" key={note}><span>{note}</span>
              <button type="button" disabled={busy} aria-label={t('Quên ','Forget ')+note}
                onClick={()=>{chat.forget(note);if(lib.notes.length===1)close()}}><X/></button>
            </div>)}
          </section>}
        </div>}
      </div>
      {!idle&&<button type="button" className="pip-chat-new" disabled={busy} onClick={()=>chat.start()}>
        <Plus/>{t('Phiên mới','New session')}
      </button>}
    </div>
  </div>
}

function Options({turn,chat,disabled}:{turn:ChatTurn;chat:Talk;disabled:boolean}){
  const {t}=useLanguage()
  const action=turn.proposal, note=turn.memory
  return <>
    {note&&<section className="pip-chat-offer">
      <b>{note.action==='remember'?t('Lưu cho lần sau?','Remember for later?'):t('Quên điều này?','Forget this?')}</b>
      <p>{note.text}</p>
      <div className="pip-chat-row">
        <button className="pip-chat-accept" disabled={disabled} onClick={()=>chat.remember(turn,true)}>
          {note.action==='remember'?t('Lưu ghi nhớ','Save memory'):t('Quên ghi nhớ','Forget preference')}</button>
        <button disabled={disabled} onClick={()=>chat.remember(turn,false)}>{t('Bỏ qua','Dismiss')}</button>
      </div>
    </section>}
    {action&&<section className="pip-chat-offer">
      <small>{t('Xem trước','Preview')} · {nameOf(t,action.program.source)} · {action.count} {t('dòng','rows')}</small>
      <strong>{action.title}</strong>
      <ol>{action.program.steps.map((s,i)=><li key={i}>{nameOf(t,s.skill)} · {explain(s,t,action.program.source==='orders')}</li>)}</ol>
      {action.replaces&&<p>{action.phase?
        t('Thay bản nháp sẽ đặt lại lượt duyệt và kiểm thử hiện tại.','Replacing this draft resets its review and test results.'):
        t('Thao tác này thay bản nháp hiện tại.','This will replace your current draft.')}</p>}
      <div className="pip-chat-row">
        <button className="pip-chat-accept" disabled={disabled} onClick={()=>void chat.adopt(turn)}>
          {action.replaces?t('Thay bản nháp','Replace draft'):t('Tạo bản nháp','Create draft')}</button>
        <button disabled={disabled} onClick={()=>chat.dismiss(turn)}>{t('Bỏ qua','Dismiss')}</button>
      </div>
    </section>}
    {turn.applied&&<small className="pip-chat-done"><Check/>{t('Đã áp dụng vào bản nháp','Applied to draft')}</small>}
  </>
}

function ToolUse({turn}:{turn:ChatTurn}){
  const {t}=useLanguage()
  const tools=turn.tools.filter(tool=>tool.name!=='suggest_memory'&&tool.name!=='prepare_query')
  if(!tools.length)return null
  const labels:Record<string,string>={
    read_results:t('Kết quả đang xem','Current results'),query_table:t('Tra bảng','Table query'),
    'sheet.aggregate':t('Tính trên bảng nội bộ','Local calculation'),
    graph_details:t('Tra graph','Graph lookup'),read_connector:t('API mẫu','Sample API'),
    prepare_table:t('Thử dữ liệu mẫu','Sample check'), prepare_extension:t('Viết và thử kỹ năng','Write and test skill'),
    reuse_extension:t('Dùng kỹ năng đã duyệt','Approved skill'),
    propose_workflow:t('Kiểm tra bản nháp','Draft check')}
  return <div className="pip-chat-sources">{tools.map((tool,i)=><small key={i}>
    {labels[tool.name]}{tool.source?' · '+nameOf(t,tool.source):''}
    {tool.count!==null?' · '+tool.count+' '+t('dòng','rows'):''}</small>)}</div>
}

export function SharedAssistant({view,context,disabled,lock,adopt,extra,draft,intro,close,bank,hub}:Props){
  const {t,language}=useLanguage()
  const chat=useConversation(language,t,hub?{...view,discovery:true}:view,adopt,lock,bank,hub?.drafts)
  const {thread,turns,problem,text,write,ask,pending,files}=chat
  const [dropping,setDropping]=useState(false)
  const busy=!!disabled||chat.busy||chat.stale
  const canvas=view.page==='canvas'
  const fresh=useRef(!!hub&&new URLSearchParams(location.search).get('new')==='1')
  useLayoutEffect(()=>{
    if(!fresh.current)return
    fresh.current=false
    const url=new URL(location.href)
    const starter=takeStarter(url.searchParams.get('starter'))
    url.searchParams.delete('starter')
    url.searchParams.delete('new')
    history.replaceState(history.state,'',url)
    chat.start(starter)
  },[chat])
  // Switching modes keeps the current conversation and unsent text in memory. Selecting
  // a suggestion starts a clean prompt, without sending it or mixing in prior chat turns.
  const lastSuggestion=useRef('')
  const compose=(prompt:string)=>{
    if(busy)return false
    if(!turns.length&&!problem&&text.trim()&&text!==lastSuggestion.current&&text!==prompt&&!confirm(t(
      'Thay yêu cầu bạn đang soạn bằng gợi ý này?', 'Replace your unsent prompt with this suggestion?')))return false
    if(turns.length||problem){
      if(!chat.start(prompt))return false
    }else write(prompt)
    lastSuggestion.current=prompt
    requestAnimationFrame(()=>chat.input.current?.focus())
    return true
  }
  if(hub?.suggestions) return <div className="pa-conversation pa-proactive">
    {hub.pip?.('suggestions')}
    {hub.suggestions(compose,busy)}
  </div>
  const title=t('Trợ lý cá nhân','Personal assistant')
  const greeting=intro||t('Bạn muốn mình giúp gì hôm nay?','What can I help with today?')
  const draftHint=draft?.suggestion
  const planning=pending==='factory'
  const composing=pending==='chat'||pending==='factory'
  const idle=!!hub&&!turns.length&&!pending&&!problem
  const latest=turns.at(-1)
  const clarifying=hub&&!latest?.project&&latest?.discovery?.stage==='clarify'
  const audio=latest&&!canvas&&latest.reply.length<=750&&<ReadAloud disabled={busy} text={latest.reply}/>
  const starters=view.workspaceDemo==='supplier'?[
    t('Vì sao hai hợp đồng Lotus khác nhau?', 'Why do the two Lotus contracts differ?'),
    t('Nhắc ai và khi nào?', 'Who needs a reminder and when?')
  ]:view.page==='agent'||view.page==='proposal'?[
    t('Giải thích quy trình này','Explain this workflow'),
    view.receipt||view.page==='proposal'?t('Kết quả có gì cần chú ý?','What stands out in these results?'):
      t('Mình có thể chạy thử như thế nào?','How can I try a run?'),
    t('Nếu đổi dữ liệu thì điều gì sẽ thay đổi?','What changes with different inputs?')
  ]:view.page==='workspace'?[
    t('Mình đang ở bước nào?','Which step am I on?'),
    t('Làm sao để dạy bằng thao tác?','How do I teach by doing?'),
    t('Gợi ý một truy vấn để thử trong Database','Suggest a query to try in Database')
  ]:[t('Mình đang ở đâu trong ứng dụng?','Where am I in the app?'),
    t('Sự cố nào mất hơn 15 phút để xác nhận?','Which incidents took over 15 minutes to acknowledge?'),
    t('Lên ý tưởng cho buổi demo 5 phút','Brainstorm a five-minute demo')]
  return <div className={'pip-chat-chat'+(hub?' pa-conversation':'')} data-idle={idle}>
    {hub?.pip?.(idle?'welcome':'chat',idle ? text : undefined)}
    {!hub&&<div className="pip-chat-heading">
      <span className="pip-chat-spark">{recorderWorkspaceEnabled?<Pip motion={pending?'thinking':'idle'}/>:<Sparkles/>}</span>
      <div><b>{title}</b><small>{context}</small></div>
      {close&&view.page!=='workspace'&&recorderEnabled&&<a className="pip-chat-home" href={home(language)}
        title={t('Về trợ lý','Assistant home')} aria-label={t('Về trợ lý','Assistant home')}><ArrowUpRight/></a>}
      {close&&<button aria-label={t('Đóng trợ lý','Close assistant')} onClick={close}><X/></button>}
    </div>}
    {!view.workspaceDemo&&(!idle||chat.lib.threads.length>1||chat.lib.notes.length>0)&&<Controls chat={chat} idle={idle}/>}
    <div ref={chat.feed} className="pip-chat-feed" role="log" tabIndex={0} aria-label={title}>
      {extra}
      {canvas&&<a href={'/?view=recorder&lang='+language} className="pip-chat-link">
        {t('Mở Skill Recorder','Open Skill Recorder')}<ArrowUpRight/></a>}
      {canvas&&recorderWorkspaceEnabled&&<a href={'/?view=workspace&lang='+language} className="pip-chat-link">
        {t('Xem PA thao tác trong Workspace','Watch PA in Workspace')}<ArrowUpRight/></a>}
      {!hub&&!turns.length&&!draftHint&&<div className="pip-chat-welcome">
        <h2>{greeting}</h2>
        <p>{t('Bạn có thể hỏi chuyện, tra dữ liệu hoặc cùng mình xây một quy trình.',
          'Ask me a question, look up data or work through a new workflow.')}</p>
        {starters.map(q=>
          <button key={q} disabled={busy} onClick={()=>{write(q);chat.input.current?.focus()}}>{q}<ArrowUpRight/></button>)}
      </div>}
      {draftHint&&<div className="pip-chat-context">
        <small>{t('Bản nháp đang mở','Open draft')}</small>
        <p>{draftHint.reply}</p>
        {draftHint.choices.map(choice=><button key={choice} disabled={busy} onClick={()=>void ask(choice)}>{choice}</button>)}
        {!turns.length&&<ReadAloud disabled={busy} text={draftHint.reply}/>}
      </div>}
      {turns.map((item,i)=><div className="pip-chat-turn" key={item.id}>
        <TurnFiles files={files} labels={item.attachments} disabled={busy}/>
        <p className="pip-chat-user">{item.user}</p>
        <ToolUse turn={item}/>
        {item.skillRejected&&<small>{t('Đã từ chối kỹ năng. Chưa tạo agent.','Skill rejected. No agent created.')}</small>}
        <div className="pip-chat-answer"><ChatReply text={item.reply}/></div>
        {hub&&item.project&&<a className="pa-project" href={projectUrl(language,item.project)}>
          {t('Tiếp tục trên Canvas','Continue on Canvas')}<ArrowUpRight aria-hidden="true"/></a>}
        {i===turns.length-1&&<>
          {hub&&item.assessment&&!item.project&&!clarifying&&<Decisions review={item.assessment}/>}
          {hub&&item.resume&&<ExecutionLibrary active={item.resume} lookup={item.lookup}/>}
          {hub&&item.discovery&&!item.project&&<ProjectBrief discovery={item.discovery} goal={item.user}
            changedFiles={(item.fileKey??'')!==files.key}
            disabled={busy} reply={ask} reject={()=>chat.rejectSkill(item)} send={brief=>chat.createAgent(item,brief,hub.createAgent)}
            assessment={item.assessment} audio={audio}/>}
          <Options turn={item} chat={chat} disabled={busy}/>
          {hub?.resume&&sameRevision(item.adopted,hub.resume.draft)&&
            <a className="pip-chat-link pa-reopen" href={hub.resume.href}>
              {hub.resume.saved?t('Mở agent đã lưu','Open saved agent'):t('Tiếp tục trên Canvas','Continue on Canvas')}<ArrowUpRight/></a>}
          {!clarifying&&audio}
        </>}
      </div>)}
      {hub&&composing&&<div className="pip-chat-turn">
        <TurnFiles files={files} labels={files.pending} disabled/>
        <p className="pip-chat-user">{chat.outgoing}</p>
      </div>}
      {pending&&<div role="status" className="pip-chat-wait">{hub&&!hub.pip?<Pip motion="thinking"/>:<span/>}{planning?t('Factory đang thiết kế và kiểm thử quy trình…','Factory is designing and testing the workflow…'):pending==='adopt'?t('Đang cập nhật bản nháp…','Updating draft…'):hub?t('Pip đang đọc ngữ cảnh…','Pip is reviewing the context…'):t('Đang trả lời…','Thinking…')}</div>}
      {problem&&<p role="alert">{problem}</p>}
      {chat.stale&&<button onClick={()=>location.reload()}>{t('Tải lại','Reload')}</button>}
    </div>
    <div className="pip-chat-compose">
      {idle&&hub.greeting}
      <form onSubmit={e=>{e.preventDefault();void ask()}} data-dropping={dropping}
        onDragOver={e=>{if(hub&&e.dataTransfer.types.includes('Files')){e.preventDefault();setDropping(!busy)}}}
        onDragLeave={()=>setDropping(false)}
        onDrop={e=>{
          if(!hub||!e.dataTransfer.files.length)return
          e.preventDefault();setDropping(false)
          if(!busy)void files.attach(Array.from(e.dataTransfer.files))
        }}
        onPaste={e=>{
          if(!hub||!e.clipboardData.files.length)return
          e.preventDefault()
          if(!busy)void files.attach(Array.from(e.clipboardData.files))
        }}>
        {hub&&!composing&&<ReferenceBar files={files} disabled={busy}/>}
        <textarea ref={chat.input} id={canvas?'pa-message':'lr-message'} className={canvas?'pa-input':''} rows={2}
          value={hub&&composing?'':text} maxLength={messageLimit} readOnly={busy} autoComplete="off"
          aria-label={canvas?t('Nhắn trợ lý cá nhân','Message personal assistant'):t('Nhắn trợ lý','Message assistant')}
          placeholder={idle?t('Mô tả công việc hoặc đặt câu hỏi…','Describe a task or ask a question…'):t('Nhắn trợ lý…','Message your assistant…')} onChange={e=>write(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void ask()}}}/>
        <div className="pip-chat-row">
          {hub?.tools}
          {hub&&<Attach files={files} disabled={busy}/>}
          {!canvas&&<Dictation key={thread.id} disabled={busy} input={chat.input} write={write}/>}
          {/* Aborting can synchronously return to idle. Never reuse the clicked stop button as a submitter. */}
          {composing||planning?<button key="stop" type="button" className="pip-chat-send"
            onClick={event=>{event.preventDefault();chat.cancel()}} aria-label={t('Dừng trả lời','Stop response')}><Square/></button>:
            <button key="send" type="submit" className="pip-chat-send" disabled={busy||(!text.trim()&&!files.pending.length)}
              aria-label={canvas?t('Gửi tin nhắn','Send message'):t('Gửi','Send')}><ArrowUp/></button>}
        </div>
      </form>
      {hub?.shortcuts}
      {hub&&idle&&<ExecutionLibrary compact/>}
      <small>{view.workspaceDemo?t('Chat tạm thời, đóng là xóa. Chỉ gửi dữ liệu mẫu cho nhà cung cấp AI.',
        'Temporary chat clears on close. Send only synthetic data to the configured AI provider.'):chat.volatile?t('Chỉ lưu được trong tab này.','Storage unavailable. This tab only.'):
        t('Chat lưu trên máy. Chỉ gửi dữ liệu mẫu cho nhà cung cấp AI.','Chats saved locally. Send only synthetic data to the configured AI provider.')}</small>
    </div>
    {idle&&hub.recent}
  </div>
}

export function CanvasAssistant({close,section,view,summary,bank}:{
  close:()=>void;section:string;view?:AgentView;summary:string;bank?:Bank
}){
  const {vi,t,language}=useLanguage()
  const modal=useRef<HTMLDialogElement>(null)
  const description=view&&describeView(view,vi)
  const [detail,show]=useState('')
  const agent=description?[description.name,description.purpose,description.note,
    description.nodes.map(n=>n.name+' '+n.detail).join(' → ')].join(' · '):summary
  useLayoutEffect(()=>{
    const panel=modal.current!,opener=document.activeElement
    panel.showModal()
    panel.querySelector('textarea')?.focus()
    return ()=>{panel.close();if(opener instanceof HTMLElement)opener.focus({preventScroll:true})}
  },[])
  function dismiss(){dismissDialog(modal.current,close)}
  return <dialog className="personal-assistant pip-chat-dialog" lang={language} ref={modal}
    aria-label={t('Trợ lý cá nhân','Personal assistant')} onCancel={e=>{if(e.currentTarget===e.target){e.preventDefault();dismiss()}}}
    onClick={e=>{if(e.target===e.currentTarget)dismiss()}} onKeyDown={e=>e.stopPropagation()}>
    <SharedAssistant bank={bank} close={dismiss} view={{page:'canvas',section,agent:agent.slice(0,1600)}}
      context={description?.name||section}
      extra={view&&<div className="pip-chat-inspect">
        <div className="pip-chat-row">{[t('Các bước','Show steps'),t('Sơ đồ','Diagram'),t('Công thức','Formula')].map(item=>
          <button key={item} aria-pressed={detail===item} onClick={()=>show(detail===item?'':item)}>{item}</button>)}</div>
        {detail&&<ChatReply text={agentGuide(detail,view,vi)??''}/>}
      </div>}
      adopt={next=>location.assign(recorderWorkspaceEnabled&&new URLSearchParams(location.search).get('from')==='pa'
        ?draftCanvas(language,next):'/?view=recorder&tool=proposal&lang='+language)}/>
  </dialog>
}
