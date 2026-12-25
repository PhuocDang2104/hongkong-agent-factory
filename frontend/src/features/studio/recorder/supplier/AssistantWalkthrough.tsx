import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Bot,ChevronDown,MousePointer2,Pause,Play,RotateCcw} from 'lucide-react'
import {symbol} from '../../Brand'
import {ChatReply,showTurn} from '../../ChatReply'
import {QueryComposer} from '../../QueryComposer'
import {useLanguage} from '../../language'
import {Pointer,useStepPlayback} from '../workspace/Playback'
import {Pointer as ProactivePointer} from '../../collaboration/Pointer'
import {SymbolIcon} from '../../supplier/SymbolIcon'
import {mailFrames} from './proactive'
import {askTracker,describeUpdate,examplePrompt,type Turn} from './followUp'
import type {DemoSession} from './types'

type Step='sheet'|'open'|'focus'|'typing'|'submit'|'manual'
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
  const [edit,stage]=useState<{frames:ReturnType<typeof mailFrames>;index:number;days:number}>()
  const [done,finish]=useState(false)
  const pending=edit?.frames[edit.index]
  const saving=!!edit&&!pending
  const frame=pending??edit?.frames.at(-1)
  const locked=busy||!!edit
  useEffect(()=>{
    if(!done)return
    const timer=window.setTimeout(()=>finish(false),1600)
    return ()=>clearTimeout(timer)
  },[done])
  const active=step!=='manual'
  const playing=active&&!paused&&!busy
  const canEdit=phase==='preview'
  const op=step==='open'?'assistant':step==='focus'||step==='typing'?'compose':step==='submit'?'prompt':undefined
  function manual(){
    set('manual')
    pause(false)
  }
  function openAssistant(){
    if(locked)return
    if(active&&!paused&&(step==='sheet'||step==='open')){
      show('query')
      set('focus')
    }else select('query')
  }
  function select(drawer:Drawer){
    if(locked)return
    manual()
    show(drawer)
    save({...thread,manual:true})
  }
  const withReply=(reply:string,version?:number):Thread=>({draft:'',manual:true,
    turns:[...turns.slice(-23),{question:draft.trim(),reply,version}]})
  function commit(days:number){
    save(withReply(''))
    extend(days,res=>{
      const count=res.records.filter(row=>row.eligible).length
      save(withReply(describeUpdate(t,res.tracker.config.reminderDays,count),res.tracker.revision))
      stage(undefined)
      finish(true)
    })
  }
  function submit(){
    const text=draft.trim()
    if(!text||locked)return
    manual()
    finish(false)
    const result=askTracker(text,config,vi,canEdit)
    if(result.days===undefined){save(withReply(result.reply));return}
    if(config.gmail||matchMedia('(prefers-reduced-motion: reduce)').matches){commit(result.days);return}
    // Until the last drop the original graph and prompt remain untouched.
    save({...thread,manual:true})
    stage({frames:mailFrames(config,result.days,vi),index:0,days:result.days})
  }
  function interrupt(){
    if(!pending)return
    stage(undefined)
    requestAnimationFrame(()=>input.current?.focus({preventScroll:true}))
  }
  const {marker:pipMarker}=useStepPlayback({
    gesture:pending?.gesture??'none',op:'proactive',revision:edit?.index??0,playing:!!pending&&!busy,agent:true,explain:true,ms:pending?.ms??0,
    advance:index=>{
      if(!edit||index!==edit.index)return
      stage({...edit,index:index+1})
      if(index+1===edit.frames.length)commit(edit.days)
    },
  })
  function replay(){
    if(!canEdit||locked)return
    example(examplePrompt(t))
    save({...thread,draft:'',manual:false})
    show('');pause(false);set('sheet')
  }
  const {marker:userMarker,rest}=useStepPlayback({
    op:step,gesture:op?'click':'none',revision:0,playing:playing&&step!=='typing',agent:false,explain:true,
    ms:step==='sheet'?2600:step==='open'?1550:step==='focus'?810:1950,
    advance:()=>{
      if(step==='sheet')set('open')
      if(step==='open'){show('query');set('focus')}
      if(step==='focus')set('typing')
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
  const write=(value:string)=>{if(locked)return;manual();save({...thread,draft:value,manual:true})}
  const takeOver=()=>{
    select('query')
    requestAnimationFrame(()=>input.current?.focus())
  }
  const guide=pending?<div className="sc-playback">
    <span>{t('Pip đang chỉnh Canvas','Pip is editing')}</span>
    <button type="button" onClick={interrupt}>{t('Dừng','Stop')}</button>
  </div>:active?<div className="sc-playback">
    <span><MousePointer2 fill="currentColor"/>{step==='sheet'?'Skill Recorder':t('Người dùng mẫu','User demo')}</span>
    <button type="button" onClick={()=>pause(!paused)} aria-label={paused?t('Tiếp tục','Resume'):t('Tạm dừng','Pause')}>
      {paused?<Play/>:<Pause/>}
    </button>
    <button type="button" onClick={takeOver}>{t('Tự nhập','Take over')}</button>
  </div>:null
  const cursor=pending? <ProactivePointer name="Pip" anchor={pipMarker} cue={{...pending.cue,onStop:interrupt}}
    ghostIcon={pending.icon?<SymbolIcon id={pending.icon}/>:undefined}/>:
    saving?<ProactivePointer name="Pip" cue={{state:'thinking',target:'send',label:t('Đang lưu…','Saving…')}}/>:
    done?<ProactivePointer name="Pip" cue={{state:'done',target:'send',label:t('Đã cập nhật Canvas','Canvas updated')}}/>:null
  return {step,panel,select,openAssistant,active,guide,takeOver,paused,pause,canEdit,replay,
    frame,locked,interrupt:pending?interrupt:undefined,
    pointer:playing&&op?<Pointer marker={userMarker} rest={rest} op={op} active agent={false}/>:cursor,
    composer:{input,draft:pending?'':draft,write,submit,busy:locked,readOnly:locked},
    turns:pending?withReply('').turns:turns,config}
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
        <p>{t('Nếp đã cập nhật bảng trạng thái. Bạn muốn mình thêm bước nào tiếp theo?',
          'Nếp updated the status sheet. What step would you like me to add next?')}</p>
      </div>
      {turns.map(({question,reply,version},i)=><div key={i}>
        <div className="bubble you"><span className="chat-speaker">{t('Bạn','You')}</span><p>{question}</p></div>
        <div className="bubble query"><span className="chat-speaker">Pip</span>
          {reply?<ChatReply text={reply}/>:<p role="status">{demo.frame?.cue.label??t('Đang cập nhật quy trình…','Updating the workflow…')}</p>}
          {version&&<small className="sc-receipt">{t('Đã cập nhật Canvas','Canvas updated')} · v{version}</small>}
        </div>
      </div>)}
    </div>
    <div className="compose-area" onPointerDown={e=>{
      if(active&&e.target===composer.input.current)demo.takeOver()
    }}>
      <QueryComposer {...composer} demo>
        {demo.frame?<span className="sc-note">{t('Pip đang chỉnh Canvas','Pip is editing')}</span>:
          active?<span className="sc-note">{t('Đang nhập mẫu','Example prompt')}</span>:
          demo.canEdit&&!config.gmail?<button type="button" disabled={composer.busy} onClick={demo.replay}>
            <RotateCcw/>{t('Xem nhập mẫu','Play example')}</button>:
          <span className="sc-note">{t('Chỉ gửi nội bộ giả lập','Simulated delivery only')}</span>}
      </QueryComposer>
    </div>
  </div>
}
