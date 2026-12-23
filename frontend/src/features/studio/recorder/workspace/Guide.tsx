import {useRef,useState} from 'react'
import {ArrowRight,ArrowUp,UserRound,Ellipsis,FlaskConical,Hand,LoaderCircle,MessageCircleQuestion,
  Pause,Play,RotateCcw,SkipForward,Volume2,VolumeX} from 'lucide-react'
import {useLanguage} from '../../language'
import type {Desk} from './Apps'
import type {Panel} from './Panels'
import type {usePlayback} from './Playback'
import {another,money,next,selected,signed,type Command} from './model'
import {cue,explains,label} from './story'
import {useGuidePosition} from './useGuidePosition'
import {Pip} from './Pip'

type Props=Desk&{open:(panel:Panel)=>void;playback:ReturnType<typeof usePlayback>;target?:Command}

function Options({s,room,open,playback}:Props){
  const {t}=useLanguage()
  const menu=useRef<HTMLDetailsElement>(null)
  const order=selected(s)
  const settings=t('Tùy chọn phát','Playback options')
  return <details className="guide-settings" ref={menu} onBlur={e=>{
    if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
  }} onKeyDown={e=>{
    if(e.key==='Escape'){
      e.currentTarget.open=false
      e.currentTarget.querySelector('summary')?.focus()
    }
  }}>
    <summary title={settings} aria-label={settings}><Ellipsis/></summary>
    <div className="guide-tools">
      {!room.pane&&<>
        <label>{t('Tốc độ','Playback speed')}
          <select value={s.speed} onChange={e=>room.send({kind:'speed',value:Number(e.target.value)})}>
            {[.75,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
          </select>
        </label>
        <button aria-pressed={playback.audio} className="wk-narrate" onClick={playback.toggle}>
          {playback.audio?<Volume2/>:<VolumeX/>}{t('Thuyết minh bằng OpenAI','Narrate with OpenAI')}
        </button>
      </>}
      <button disabled={s.status==='checking'} onClick={()=>{
        if(menu.current)menu.current.open=false
        open('reset')
      }}><RotateCcw/>{t('Xem lại từ đầu','Restart walkthrough')}</button>
      {s.plan&&<small className="guide-source">ATOMS · {s.plan.model}</small>}
      <div className="wk-buffer">{s.steps.includes('read')&&<>
        <span>{s.message.invoice} · {s.message.code}</span><span>{money(s.message.billed)} ₫</span>
        {order&&s.steps.includes('price')&&<span>PO · {money(order.amount)} ₫</span>}
      </>}</div>
    </div>
  </details>
}

export function Guide(props:Props){
  const {s,room,open,target}=props
  const {t}=useLanguage()
  const op=next(s)
  const story=cue(s,t)
  const planning=s.status==='planning'
  const busy=s.status==='checking'||planning,finished=s.status==='finished'
  const manual=s.control==='manual'&&s.status==='working'
  const canDrive=s.status==='working'||op==='another'
  const playing=s.control==='play'&&canDrive
  const result=s.rows.at(-1)
  const step=Math.min(10,s.steps.length+Number(!finished&&!s.issue&&!busy))
  const handoff=op==='another'
  const agent=!manual&&(!!s.plan||planning||s.issue==='planner'||handoff)
  const motion=busy?'thinking':playing&&target&&!handoff?'working':'idle'
  const stage=s.issue??(finished?'result':manual?'manual':agent?op:'example')
  const [override,setOverride]=useState<{stage?:string;show:boolean}>()
  const [pinned,pin]=useState(false)
  const [hover,over]=useState(false)
  const visible=handoff||(override&&override.stage===stage?override.show:
    (!room.pane||room.pane===s.app)&&(!manual||!!s.issue)&&explains(s))
  const expanded=visible&&(pinned||hover)
  const home=useRef<HTMLButtonElement>(null)
  const coach=useRef<HTMLDivElement>(null)
  const toggle=useRef<HTMLButtonElement>(null)
  useGuidePosition({coach,visible,target,line:s.line,app:room.pane??s.app,human:!agent})
  const controls=t('Điều khiển phát','Playback controls')
  const fold=t('Thu gọn hướng dẫn','Hide guidance')
  const who=agent?'ATOMS':manual?t('Bạn tự làm','Your turn'):t('Người dùng','User demo')
  const transport=manual?t('Giao lại cho PA','Let PA continue'):playing?t('Tạm dừng','Pause'):t('Tiếp tục','Resume')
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
  return <section className="wk-player" aria-label={controls} data-agent={agent} data-docked={!visible}>
    <button className="guide-home" ref={home} aria-expanded={handoff?expanded:visible} aria-controls={handoff?'guide-actions':'guide-content'}
      aria-label={handoff?controls+' · ATOMS':who+' · '+(visible?fold:t('Hiện hướng dẫn','Show guidance'))}
      title={handoff?controls:visible?fold:t('Hiện hướng dẫn','Show guidance')} onClick={()=>handoff?toggle.current?.click():display(!visible)}>
      {agent?<Pip motion={motion}/>:<UserRound/>}<b>{who}</b><small>{planning?'…':step+'/10'}</small>
    </button>
    <button className="wk-play" disabled={!canDrive} aria-label={transport} title={transport+' · '+t('Phím cách','Space')} onClick={play}>
      {icon}{manual&&<span>{t('Giao lại','Hand back')}</span>}
    </button>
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
            {agent?<Pip motion={motion}/>:<UserRound/>}
            {handoff?t('Phần 2 / 2  ·  Bàn giao','Part 2 of 2  ·  Handoff'):who}<Ellipsis/>
          </button>
          {!handoff&&<button className="guide-fold" aria-label={fold} title={fold} onClick={()=>display(false)}><ArrowUp/></button>}
        </div>
        <div className="wk-caption" aria-live="polite" aria-atomic="true">
          {handoff&&<h2>{story.title}</h2>}
          <p>{story.body} {manual&&op&&op!=='another'&&<em>{t('Chọn','Select')} “{label(op,t)}”</em>}</p>
          {finished&&result&&!handoff&&<small>{result.row.invoice} · {signed(result.row.delta)} ₫</small>}
        </div>
          {s.status==='blocked'&&<button className="wk-primary" onClick={()=>{
            if(s.issue==='network'||s.issue==='planner')room.send({kind:'retry'})
            else if(s.issue==='stale')location.reload()
            else if(s.issue==='limit')open('reset')
            else open('challenge')
          }}>{s.issue==='network'||s.issue==='planner'?t('Thử lại','Retry'):s.issue==='stale'||s.issue==='limit'?t('Bắt đầu lại','Restart'):
            t('Thay dữ liệu','Edit input')}<ArrowRight/></button>}
          {finished&&another(s)&&<button className="wk-primary" data-work="another" onClick={()=>room.perform('another')}>
            {s.round==='lesson'?t('Xem ATOMS làm việc','Watch ATOMS work'):t('Hóa đơn tiếp theo','Next invoice')}<ArrowRight/></button>}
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
