import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Bot,ChevronDown,MousePointer2,Pause,Play,RotateCcw} from 'lucide-react'
import {symbol} from '../../Brand'
import {ChatReply,showTurn} from '../../ChatReply'
import {QueryComposer} from '../../QueryComposer'
import {useLanguage} from '../../language'
import {Pointer,useStepPlayback} from '../workspace/Playback'
import {askTracker,describeUpdate,examplePrompt,type Turn} from './followUp'
import type {DemoSession} from './types'

type Step='sheet'|'open'|'typing'|'submit'|'manual'
export type Drawer='query'|'activity'|'skills'|''
export type Thread={draft:string; turns:Turn[];manual:boolean}
export type Conversation={
  session:DemoSession;busy:boolean;thread:Thread;save:(next:Thread)=>void
  extend:(days:number,after:(next:DemoSession)=>void)=>void
}

// This is a replay of the user's edit, not an approval. Both paths submit the
// same composer to the supplier Query parser and can only request a new preview.
export function useAssistantWalkthrough({session,busy,thread,save,extend}:Conversation){
  const {t,vi}=useLanguage()
  const {draft,turns}=thread
  const {config,phase}=session.tracker
  const [step,set]=useState<Step>(thread.manual||thread.draft||config.gmail?'manual':'sheet')
  const [paused,pause]=useState(false)
  const [panel,show]=useState<Drawer>(turns.length||draft?'query':'')
  const [sample,example]=useState(()=>examplePrompt(t))
  const input=useRef<HTMLTextAreaElement>(null)
  const active=step!=='manual'
  const playing=active&&!paused&&!busy
  const canEdit=phase==='preview'
  const op=step==='open'?'assistant':step==='typing'?'compose':step==='submit'?'prompt':undefined
  function manual(){
    set('manual')
    pause(false)
  }
  function openAssistant(){
    if(active&&!paused&&(step==='sheet'||step==='open')){
      show('query')
      set('typing')
    }else select('query')
  }
  function select(drawer:Drawer){
    manual()
    show(drawer)
    save({...thread,manual:true})
  }
  function submit(){
    const text=draft.trim()
    if(!text||busy)return
    manual()
    const result=askTracker(text,config,vi,canEdit)
    const next=(reply:string,version?:number)=>save({draft:'',manual:true,turns:[...turns.slice(-23),{question:text,reply,version}]})
    if(result.days===undefined){next(result.reply);return}
    next('')
    extend(result.days,res=>{
      const count=res.records.filter(row=>row.eligible).length
      next(describeUpdate(t,res.tracker.config.reminderDays,count),res.tracker.revision)
    })
  }
  function replay(){
    if(!canEdit||busy)return
    example(examplePrompt(t))
    save({...thread,draft:'',manual:false})
    show('');pause(false);set('sheet')
  }
  useStepPlayback({
    op:step,revision:0,playing:playing&&step!=='typing',agent:false,explain:true,
    ms:step==='sheet'?2600:step==='open'?1550:1950,
    advance:()=>{
      if(step==='sheet')set('open')
      if(step==='open'){show('query');set('typing')}
      if(step==='submit')submit()
    },
  })
  useLayoutEffect(()=>{
    if(step==='typing')input.current?.focus({preventScroll:true})
    if(step==='typing'||step==='submit'){
      const field=input.current
      if(field)field.scrollTop=field.scrollHeight
    }
  },[step,draft])
  useEffect(()=>{
    if(!playing||step!=='typing')return
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    const id=window.setTimeout(()=>{
      const value=reduced?sample:sample.slice(0,draft.length+2)
      save({...thread,draft:value})
      if(value===sample)set('submit')
    },reduced?450:78)
    return ()=>window.clearTimeout(id)
  },[step,playing,thread,draft,sample,save])
  const write=(value:string)=>{if(busy)return;manual();save({...thread,draft:value,manual:true})}
  const takeOver=()=>{
    select('query')
    requestAnimationFrame(()=>input.current?.focus())
  }
  const guide=active?<div className="sc-playback">
    <span><MousePointer2 fill="currentColor"/>{step==='sheet'?'Skill Recorder':t('Người dùng mẫu','User demo')}</span>
    <button type="button" onClick={()=>pause(!paused)} aria-label={paused?t('Tiếp tục','Resume'):t('Tạm dừng','Pause')}>
      {paused?<Play/>:<Pause/>}
    </button>
    <button type="button" onClick={takeOver}>{t('Tự nhập','Take over')}</button>
  </div>:null
  return {step,panel,select,openAssistant,active,guide,takeOver,paused,pause,canEdit,replay,
    pointer:playing&&op?<Pointer op={op} active agent={false}/>:null,
    composer:{input,draft,write,submit,busy},turns,config}
}

export function AssistantThread({demo}:{demo:ReturnType<typeof useAssistantWalkthrough>}){
  const {t}=useLanguage()
  const feed=useRef<HTMLDivElement>(null)
  const {composer,turns,active,config}=demo
  useEffect(()=>{showTurn(feed.current,'.bubble')},[turns])
  return <div className="query-body canvas-coach">
    <div className="row query-select">
      <div className="session-select"><label><Bot/>
        <select aria-label={t('Phiên làm việc','Build session')} value="supplier" disabled>
          <option value="supplier">Supplier Status Tracker</option>
        </select><ChevronDown/>
      </label></div>
    </div>
    <div className="conversation" ref={feed} role="log" aria-label={t('Cuộc trò chuyện trong Query','Query conversation')}>
      <div className="query-intro">
        <img alt="" className="atoms-mark" src={symbol} width="32" height="32"/>
        <h2>Supplier Status Tracker</h2>
        <p>{t('Skill Recorder đã ghi lại cách cập nhật bảng trạng thái. Bạn muốn thêm bước nào sau đó?',
          'Skill Recorder captured the status sheet update. What should happen next?')}</p>
      </div>
      {turns.map(({question,reply,version},i)=><div key={i}>
        <div className="bubble you"><span className="chat-speaker">{t('Bạn','You')}</span><p>{question}</p></div>
        <div className="bubble query"><span className="chat-speaker">ATOMS</span>
          {reply?<ChatReply text={reply}/>:<p role="status">{t('Đang cập nhật quy trình…','Updating the workflow…')}</p>}
          {version&&<small className="sc-receipt">{t('Đã cập nhật Canvas','Canvas updated')} · v{version}</small>}
        </div>
      </div>)}
    </div>
    <div className="compose-area" onPointerDown={e=>{
      if(active&&e.target===composer.input.current)demo.takeOver()
    }}>
      <QueryComposer {...composer} demo>
        {active?<span className="sc-note">{t('Đang nhập mẫu','Example prompt')}</span>:
          demo.canEdit&&!config.gmail?<button type="button" disabled={composer.busy} onClick={demo.replay}>
            <RotateCcw/>{t('Xem nhập mẫu','Play example')}</button>:
          <span className="sc-note">{t('Chỉ gửi nội bộ giả lập','Simulated delivery only')}</span>}
      </QueryComposer>
    </div>
  </div>
}
