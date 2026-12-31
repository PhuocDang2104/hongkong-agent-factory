import {useRef,useState} from 'react'
import {ArrowRight,ArrowUp,ClipboardCheck,Ellipsis,FlaskConical,Gauge,Hand,ListOrdered,LoaderCircle,LockKeyhole,MessageCircleQuestion,
  Pause,Play,LogOut,Radio,RotateCcw,SkipForward,UserRound,Volume2,VolumeX} from 'lucide-react'
import {useLanguage} from '../../language'
import type {Desk} from './Apps'
import type {Panel} from './Panels'
import type {usePlayback} from './Playback'
import {another,demoCanvas,money,next,recorded,selected,type Command} from './model'
import {cue,explains,label} from './story'
import {useGuidePosition} from './useGuidePosition'
import type {Marker} from './pointerMotion'
import {Nep} from './Nep'
import {detail} from '../../assistant/agents'
import {recorderWorkspaceEnabled} from '../../deployment'

type Props=Desk&{open:(panel:Panel)=>void;playback:ReturnType<typeof usePlayback>;target?:Command}

function Options({s,room,open,playback}:Props){
  const {t}=useLanguage()
  const menu=useRef<HTMLDetailsElement>(null)
  const order=selected(s)
  const settings=t('Tùy chọn demo','Demo options')
  const busy=s.status==='checking'||s.status==='planning'
  function closeMenu(){
    if(!menu.current)return
    menu.current.open=false
    menu.current.querySelector('summary')?.focus({preventScroll:true})
  }
  function show(panel:Panel){
    closeMenu()
    open(panel)
  }
  return <details className="guide-settings" ref={menu} onBlur={e=>{
    if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
  }} onKeyDown={e=>{
    if(e.key==='Escape')closeMenu()
  }}>
    <summary title={settings} aria-label={settings}><Ellipsis/></summary>
    <div className="guide-tools">
      {!room.pane&&s.demo!=='complete'&&<>
        <label><Gauge/>{t('Tốc độ','Playback speed')}
          <select value={s.speed} onChange={e=>room.send({kind:'speed',value:Number(e.target.value)})}>
            {[.75,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
          </select>
        </label>
        <button aria-pressed={playback.audio} className="wk-narrate" onClick={playback.toggle}>
          {playback.audio?<Volume2/>:<VolumeX/>}{t('Thuyết minh bằng AI','Narrate with the configured AI provider')}
        </button>
      </>}
      {s.demo!=='complete'&&<button disabled={busy} onClick={()=>show('reset')}><RotateCcw/>{t('Xem lại từ đầu','Restart walkthrough')}</button>}
      <div className="guide-extras">
        <button className="wk-challenge" disabled={busy} onClick={()=>show('challenge')}>
          <FlaskConical/>{t('Thử thách Nếp','Challenge Nếp')}</button>
        <button disabled={busy} onClick={()=>show('teach')}><Radio/>{t('Tự ghi','Record my own')}</button>
        <button className="wk-tape" disabled={busy} onClick={()=>show('trace')}>
          <ListOrdered/>{t('Bản ghi','Log')}<small>{s.entries.length}</small></button>
        {!room.pane&&s.demo!=='complete'&&<button disabled={s.status==='checking'} onClick={room.togglePractice}>
          <LogOut/>{t('Kết thúc thực hành','End practice')}</button>}
      </div>
      {s.round==='teach'&&s.status==='finished'&&another(s)&&
        <button onClick={()=>{closeMenu();room.perform('another')}}>
          <ArrowRight/>{t('Thử hóa đơn tiếp theo','Try the next invoice')}</button>}
      {s.plan&&<small className="guide-source" title={s.plan.factory.release}>{s.plan.model} · {s.plan.factory.release.slice(0,8)}</small>}
      <div className="wk-buffer">{s.steps.includes('read')&&<>
        <span>{s.message.invoice} · {s.message.code}</span><span>{money(s.message.billed)} ₫</span>
        {order&&s.steps.includes('price')&&<span>PO · {money(order.amount)} ₫</span>}
      </>}</div>
    </div>
  </details>
}

type DemoGuideProps={
  marker:Marker;agent:boolean;planning?:boolean;handoff?:boolean;visible:boolean
  app:string;target?:string;line:number;step:number;body:string
}
export function DemoGuide({marker,agent,planning,handoff,visible,app,target,line,step,body}:DemoGuideProps){
  const {t}=useLanguage()
  const coach=useRef<HTMLDivElement>(null)
  useGuidePosition({coach,app,target,line,human:!agent,visible:visible&&!handoff,follow:agent?undefined:marker})
  const motion=planning?'thinking':target&&!handoff?'working':'idle'
  const who=agent?'Nếp':t('Người dùng mẫu','User demo')
  const icon=agent?<Nep motion={motion}/>:<UserRound/>
  return <section className="wk-demo" data-agent={agent}>
    <span className="demo-lock"><LockKeyhole/>{t('Chỉ xem','View only')}
      <span>{t('· Tự do khám phá sau demo','· Explore freely after the demo')}</span>
    </span>
    <div className="demo-phase">
      <span>{icon}</span>{who}
      <b>{planning||handoff?t('Phần 2','Part 2'):step+'/10'}</b>
    </div>
    <div className="wk-coach" ref={coach} hidden={handoff||!visible}>
      <div className="guide-bubble">
        {agent&&<div className="demo-speaker">{icon}{who}</div>}
        <div className="wk-caption"><p>{body}</p></div>
      </div>
    </div>
  </section>
}

export function Guide(props:Props){
  const {s,room,target}=props
  const {t}=useLanguage()
  if(s.demo==='watching'){
    const rest=props.playback.rest
    const handoff=next(s)==='another'
    const planning=s.status==='planning'
    return <DemoGuide marker={props.playback.marker} agent={!!s.plan||planning||handoff||s.issue==='planner'} planning={planning} handoff={handoff}
      app={room.pane??s.app} target={rest?.op??target} line={s.line} body={rest?.body??cue(s,t).body}
      step={rest?.step??Math.min(10,s.steps.length+Number(!s.issue&&s.status==='working'))}
      visible={(!room.pane||room.pane===s.app)&&s.status!=='blocked'&&(rest?.explain??explains(s))}/>
  }
  return <InteractiveGuide {...props}/>
}

function InteractiveGuide(props:Props){
  const {s,room,open,target}=props
  const saved=s.agentId
  const {t,language}=useLanguage()
  const op=next(s)
  const story=cue(s,t)
  const planning=s.status==='planning'
  const busy=s.status==='checking'||planning,finished=s.status==='finished'
  const manual=s.control==='manual'&&s.status==='working'
  const canDrive=s.status==='working'||op==='another'
  const playing=s.control==='play'&&canDrive
  const result=s.rows.at(-1)
  const canvas=demoCanvas(s,language)
  const edited=result&&recorded(s,result.line)?.changed
  const final=finished&&result&&op!=='another'
  const step=Math.min(10,s.steps.length+Number(!finished&&!s.issue&&!busy))
  const handoff=op==='another'
  const agent=!manual&&(s.status==='ready'||!!s.plan||planning||s.issue==='planner'||handoff)
  const motion=busy?'thinking':playing&&target&&!handoff?'working':'idle'
  const stage=s.issue??(finished?'result':manual?'manual':agent?op:'example')
  const [override,setOverride]=useState<{stage?:string;show:boolean}>()
  const [pinned,pin]=useState(false)
  const [hover,over]=useState(false)
  const visible=handoff||(override&&override.stage===stage?override.show:
    s.demo!=='complete'&&(!room.pane||room.pane===s.app)&&(!manual||!!s.issue||s.round==='teach')&&explains(s))
  const expanded=visible&&(pinned||hover)
  const home=useRef<HTMLButtonElement>(null)
  const coach=useRef<HTMLDivElement>(null)
  const toggle=useRef<HTMLButtonElement>(null)
  useGuidePosition({coach,visible,target,line:s.line,app:room.pane??s.app,human:!agent&&!finished})
  const controls=t('Điều khiển phát','Playback controls')
  const fold=t('Thu gọn hướng dẫn','Hide guidance')
  const who=agent?'Nếp':s.round==='teach'?(finished?t('Đã ghi','Recorded'):t('Đang ghi','Recording')):
    manual?t('Bạn tự làm','Your turn'):t('Người dùng mẫu','User demo')
  const transport=manual?t('Tiếp tục phát','Resume playback'):playing?t('Tạm dừng','Pause'):t('Tiếp tục','Resume')
  function display(show:boolean){
    setOverride({stage,show})
    pin(false);over(false)
    if(!show)home.current?.focus({preventScroll:true})
  }
  function play(){
    if(manual)setOverride(undefined)
    room.send({kind:'control',value:playing?'pause':'play'})
  }
  const icon=busy?<LoaderCircle/>:playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>
  const name=s.demo==='complete'?t('Kết quả','Results'):who
  return <section className="wk-player" aria-label={controls} data-agent={agent} data-docked={!visible}>
    <button className="guide-home" ref={home} aria-expanded={handoff?expanded:visible} aria-controls={handoff?'guide-actions':'guide-content'}
      aria-label={s.demo==='complete'?name:handoff?controls+' · Nếp':who+' · '+(visible?fold:t('Hiện hướng dẫn','Show guidance'))}
      title={s.demo==='complete'?name:handoff?controls:visible?fold:t('Hiện hướng dẫn','Show guidance')} onClick={()=>handoff?toggle.current?.click():display(!visible)}>
      {s.demo==='complete'?<ClipboardCheck/>:agent?<Nep motion={motion}/>:<UserRound/>}<b>{name}</b>
      {s.demo!=='complete'&&<small>{s.status==='ready'?'':planning||handoff?'…':step+'/10'}</small>}
    </button>
    {s.demo!=='complete'&&<button className="wk-play" disabled={!canDrive} aria-label={transport} title={transport+' · '+t('Phím cách','Space')} onClick={play}>
      {icon}{manual&&<span>{t('Giao lại','Hand back')}</span>}
    </button>}
    <Options {...props}/>
    <div className="wk-coach" ref={coach} id="guide-content" hidden={!visible} data-expanded={expanded} data-handoff={handoff}
      onPointerEnter={e=>{if(e.pointerType==='mouse')over(true)}} onPointerLeave={()=>over(false)}
      onKeyDown={e=>{
        if(e.key==='Escape'){
          if(expanded){pin(false);over(false);toggle.current?.focus()}
          else if(!handoff)display(false)
        }
      }}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))pin(false)}}>
      <div className="guide-bubble">
        <div className="guide-status">
          <button className="guide-toggle" ref={toggle} title={controls} aria-label={controls} aria-expanded={expanded}
            aria-controls="guide-actions" onClick={()=>pin(!pinned)}>
            {agent?<Nep motion={motion}/>:<UserRound/>}
            {handoff?t('Phần 2 / 2 · Agent thực hiện','Part 2 of 2 · Agent run'):who}<Ellipsis/>
          </button>
          {!handoff&&<button className="guide-fold" aria-label={fold} title={fold} onClick={()=>display(false)}><ArrowUp/></button>}
        </div>
        <div className="wk-caption" aria-live="polite" aria-atomic="true">
          {handoff&&<h2>{story.title}</h2>}
          <p>{final&&edited?t('Dòng đã sửa thủ công. Hãy thử lại để kiểm tra trước khi lưu.','This row has manual edits. Run a new challenge to verify it before saving.'):story.body} {manual&&op&&op!=='another'&&<em>{t('Chọn','Select')} “{label(op,t)}”</em>}</p>
          {final&&!edited&&s.round==='teach'&&<small>{t('Đã ghi','Recorded')} · {result.steps.length} {t('thao tác','actions')}</small>}
        </div>
          {s.status==='ready'&&<button className="wk-primary" onClick={()=>open('challenge')}>
            {t('Nhập hóa đơn mới','Enter an invoice')}<ArrowRight/></button>}
          {s.status==='blocked'&&<button className="wk-primary" onClick={()=>{
            if(s.issue==='network'||s.issue==='planner')room.send({kind:'retry'})
            else if(s.issue==='stale')location.reload()
            else if(s.issue==='limit')open('reset')
            else open('challenge')
          }}>{s.issue==='network'||s.issue==='planner'?t('Thử lại','Retry'):s.issue==='stale'||s.issue==='limit'?t('Bắt đầu lại','Restart'):
            t('Thay dữ liệu','Edit input')}<ArrowRight/></button>}
          {final&&!room.pane&&<div className="wk-finale" data-saved-agent={!!saved}>
            {canvas&&<a className="wk-quiet" href={canvas}>{t('Xem Canvas','View Canvas')}<ArrowRight/></a>}
            <button className={recorderWorkspaceEnabled&&s.round==='challenge'&&!edited&&!saved?'wk-quiet':'wk-primary'} onClick={()=>open('challenge')}>
              <FlaskConical/>{s.round==='challenge'?t('Thử dữ liệu khác','Try other data'):t('Thử thách Nếp','Challenge Nếp')}</button>
            {recorderWorkspaceEnabled&&(saved?<a href={detail(language,saved)}>{t('Mở agent','Open agent')}<ArrowRight/></a>:
              <button className={s.round==='challenge'?'wk-primary':'wk-quiet'} disabled={edited}
                onClick={()=>open('save')}>{t('Lưu thành agent','Save as agent')}<ArrowRight/></button>)}
          </div>}
          {finished&&handoff&&another(s)&&<button className="wk-primary" data-work="another" onClick={()=>room.perform('another')}>
            {t('Xem Nếp làm việc','Watch Nếp work')}<ArrowRight/></button>}
        </div>
        <div id="guide-actions" className="guide-actions" hidden={!expanded}>
          {canDrive&&<button aria-label={transport+' · '+t('Hướng dẫn','Guide')} title={transport} onClick={play}>{icon}</button>}
          {!room.pane&&canDrive&&<button title={t('Bước tiếp theo','Next step')} onClick={()=>{
            room.send({kind:'control',value:'pause'})
            room.advance(room.snapshot().state!.revision)
          }}><SkipForward/></button>}
          <button disabled={busy} title={t('Hỏi PA','Ask PA')} onClick={()=>open('assistant')}><MessageCircleQuestion/></button>
          {canDrive&&op!=='another'?<button className="guide-take" onClick={()=>{
            setOverride(undefined);pin(false);over(false)
            room.send({kind:'control',value:manual?'play':'manual'})
            home.current?.focus({preventScroll:true})
          }}>
            {manual?<Play/>:<Hand/>}{manual?t('Giao lại','Hand back'):t('Tôi tự làm','Take control')}
          </button>:<button className="guide-take" disabled={busy} onClick={()=>open('challenge')}>
            <FlaskConical/>{t('Đổi dữ liệu','Change inputs')}</button>}
        </div>
    </div>
  </section>
}
