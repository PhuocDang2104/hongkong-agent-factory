import {useEffect,useState} from 'react'
import {ArrowLeft,ArrowRight,ChevronRight,Hand,Pause,Play,RotateCcw,ShieldCheck,SkipForward} from 'lucide-react'
import {AssistantDrawer,PipButton} from '../../assistant/AssistantDrawer'
import {draftCanvas,home,openTool} from '../../assistant/agents'
import {recorderWorkspaceEnabled} from '../../deployment'
import {LanguageProvider,useLanguage} from '../../language'
import {preference} from '../../preference'
import {SymbolIcon} from '../../supplier/SymbolIcon'
import {request} from '../flow'
import {Pip} from '../workspace/Pip'
import {Canvas} from './Canvas'
import {Pointer,Prompt,tour} from './Guide'
import {Mail} from './Mail'
import {Sources} from './Sources'
import {StatusSheet} from './StatusSheet'
import {apps,firstId,nextId,type App,type CaseRow} from './types'
import {useTracker} from './useTracker'
import './room.css'
import './outputs.css'

type Stage='intro'|'an'|'handoff'|'pip'|'compare'|'brief'|'tracker'
type Location={app:App;selected:string;detail:boolean}
const titles={teams:'Teams',ariba:'SAP Ariba',risk:'Risk platform',suppliers:'Supplier list',sheet:'Status sheet',gmail:'Gmail',canvas:'Canvas'}
const hosts={teams:'teams.example/Procurement × Risk',ariba:'contracts.ariba.example',risk:'risk.example/assessments',
  suppliers:'excel.example/Supplier list',sheet:'sheets.example/Supplier Status Tracker',gmail:'mail.example/drafts',canvas:'atoms.example/Supplier Status Tracker'}
const start:Location={app:'teams',detail:false,selected:firstId}

function Room({rows,reset}:{rows:CaseRow[];reset:()=>void}){
  const {language,t}=useLanguage()
  const [stage,change]=useState<Stage>('intro')
  const [index,step]=useState(0)
  const [paused,pause]=useState(false)
  const [speed,rate]=useState(1)
  const [exploring,explore]=useState(false)
  const [assistant,chat]=useState(false)
  const [pane,setPane]=useState<Location>(start)
  const [edits,edit]=useState<Record<string,string>>({})
  const {issue,error,busy,session,retry}=useTracker()
  const all=session?.records??rows
  const pair=[firstId,nextId].map(id=>all.find(r=>r.id===id)!)
  const pip=['pip','compare','brief','tracker'].includes(stage)
  const subject=pair[pip?1:0]
  const beats=tour(subject,pip,t)
  const beat=beats[index]
  const watching=!exploring&&(stage==='an'||stage==='pip')
  const terminal=stage==='tracker'
  const modal=!exploring&&['intro','handoff','brief'].includes(stage)
  const {app,selected,detail}=watching?{...beat,selected:subject.id}:pane
  // A row appears at the instant the cursor records its outcome. The full sheet follows the brief.
  const written=beat.app==='sheet'&&beat.detail
  const demonstrated=pip||stage==='handoff'||stage==='an'&&written
  const checked=stage==='compare'||stage==='brief'||stage==='pip'&&written
  const sheetRows=terminal?all:checked?pair:demonstrated?[pair[0]]:[]
  const tracker=session?.tracker
  const visibleDraft=app==='gmail'&&(tracker?.drafts.find(d=>d.id===selected)??tracker?.drafts[0])
  const active=all.find(r=>r.id===(visibleDraft?visibleDraft.id:selected))??subject

  function go(app:App,id=selected,detail=false){
    if(busy)return
    setPane({app,selected:id,detail})
    if(!terminal&&stage!=='compare')explore(true)
  }
  function finish(){
    change(pip?'compare':'handoff')
    setPane({app:'sheet',selected:subject.id,detail:false})
    step(0)
    pause(false)
  }
  function advance(){
    if(index===beats.length-1)finish()
    else step(index+1)
  }
  useEffect(()=>{
    if(!watching||paused||assistant||document.hidden)return
    const timer=setTimeout(advance,(beat.caption?Math.max(2600,beat.caption.length*46):1000)/speed)
    return ()=>clearTimeout(timer)
  },[stage,index,speed,watching,paused,assistant])
  useEffect(()=>{
    function visibility(){if(document.hidden)pause(true)}
    document.addEventListener('visibilitychange',visibility)
    return ()=>document.removeEventListener('visibilitychange',visibility)
  },[])
  useEffect(()=>{
    document.querySelector('[data-browser-tab="'+app+'"]')?.scrollIntoView({inline:'nearest',block:'nearest'})
  },[app])
  function restart(){
    if((session||index>0)&&!window.confirm(t('Bắt đầu lại và bỏ kết quả trong phiên này?', 'Restart and discard the current results?')))return
    reset()
  }
  function takeOver(){
    setPane({app,selected,detail})
    explore(true)
    pause(false)
  }
  const resume=()=>{explore(false);pause(false)}
  const dialogActions=(label:string,action:()=>void)=><>
    <button data-dismiss disabled={busy} onClick={takeOver}>{t('Tự khám phá','Explore freely')}</button>
    <button className="sr-main" disabled={busy} onClick={action}>{busy?t('Đang xử lý…','Working…'):label}<ArrowRight size={16}/></button>
  </>
  const failure=error&&<div className="sr-error" role="alert">{error}
    <button disabled={busy} onClick={retry??reset}>{retry?t('Thử lại','Retry'):t('Bắt đầu lại','Restart')}</button></div>
  const action=terminal&&tracker?.phase==='review'?'sheet':terminal&&tracker?.phase!=='preview'?'gmail':'canvas'
  return <div className="supplier-room" data-theme={preference('theme')==='dark'?'dark':'light'}
    data-stage={stage} data-phase={tracker?.phase} data-active={app}>
    <header className="sr-browser">
      <nav aria-label={t('Ứng dụng','Applications')}>
        {apps.map(tab=><button key={tab} data-browser-tab={tab} aria-current={tab===app?'page':undefined}
          disabled={busy||!terminal&&(tab==='gmail'||tab==='canvas')}
          onClick={()=>go(tab)}>
          {tab==='teams'?<span>T</span>:tab==='canvas'?<span>⌘</span>:<SymbolIcon id={tab}/>}
          {titles[tab]}
        </button>)}
      </nav>
      <div className="sr-toolbar">
        <a href={recorderWorkspaceEnabled?home(language):'/?view=assistant&lang='+language}
          aria-label={t('Về trợ lý','Back to Assistant')}><ArrowLeft size={17}/></a>
        <button disabled={busy} onClick={restart} title={t('Xem lại từ đầu','Restart demo')} aria-label={t('Xem lại từ đầu','Restart demo')}><RotateCcw size={15}/></button>
        <div className="sr-address"><ShieldCheck size={14}/><span>{hosts[app]}{detail&&!watching?'/'+selected:''}</span>
          <small>{t('Mô phỏng','Simulation')}</small></div>
        {watching?<div className="sr-guide">
          {pip?<Pip motion="working"/>:<span className="sr-avatar">MA</span>}
          <strong>{pip?t('Pip thực hiện','Pip at work'):t('An làm mẫu','An demonstrates')}</strong>
          <small>{index+1}/{beats.length}</small>
          <button onClick={()=>pause(!paused)} aria-label={paused?t('Phát tiếp','Play'):t('Tạm dừng','Pause')}>
            {paused?<Play size={16}/>:<Pause size={16}/>}</button>
          <button onClick={()=>rate(speed===1?2:speed===2?4:1)} aria-label={t('Tốc độ','Speed')}>{speed}×</button>
          <button onClick={advance} aria-label={t('Bước kế','Next step')}><SkipForward size={15}/></button>
          <button onClick={takeOver} aria-label={t('Tự thao tác','Take over')}><Hand size={15}/>{t('Tự thao tác','Take over')}</button>
        </div>:exploring?<button className="sr-main" onClick={resume}>{t('Tiếp tục demo','Resume demo')} <Play size={13}/></button>:
        terminal&&action!==app?<button className="sr-main" disabled={busy} onClick={()=>go(action)}>{titles[action]} <ChevronRight size={15}/></button>:null}
        <PipButton open={()=>chat(true)}/>
      </div>
    </header>
    {!modal&&failure}
    <div className="sr-viewport" inert={watching||busy}>
      {app==='sheet'?<StatusSheet rows={sheetRows} selected={selected} select={id=>go('sheet',id)}
        preview={tracker?.phase==='preview'} busy={busy} insert={watching&&!beat.detail?subject.id:undefined}
        visit={(source,id)=>go(source,id,true)}
        review={tracker?.phase==='review'?()=>issue({action:'review'},next=>setPane({app:'gmail',selected:next.tracker.drafts[0]?.id??firstId,detail:false})):undefined}/>:
      app==='gmail'?<Mail drafts={tracker?.drafts??[]} rows={all} selected={selected} select={id=>go('gmail',id)}
        busy={busy} edits={edits} edit={(text,id)=>edit({...edits,[id]:text})} sheet={()=>go('sheet')}
        decide={(action,id,body)=>issue({action,id,body},()=>{
          edit(previous=>{const rest={...previous};delete rest[id];return rest})
          setPane({app:'gmail',detail:false,selected:id})
        })}/>:
      app==='canvas'?session&&<Canvas session={session} go={go} busy={busy}
        run={()=>issue({action:'run'},()=>setPane({app:'sheet',selected:firstId,detail:false}))}/>:
      <Sources app={app} selected={selected} rows={all} detail={detail} watching={watching}
        open={id=>go(app,id,true)} back={()=>go(app)} visit={(source,id)=>go(source,id,true)}/>}
    </div>
    {watching&&<Pointer beat={beat} pip={pip} speed={speed}/>}
    {stage==='compare'&&<div className="sr-compare">
      <Pip motion="idle"/><div><b>{t('Cùng VN-341, hai kết quả','Same VN-341, different outcomes')}</b>
        <span>{t('AR-26001 chờ Risk. Chỉ AR-26009 có thể trình ký.', 'AR-26001 is waiting on Risk. Only AR-26009 is ready to sign.')}</span></div>
      {app!=='sheet'&&<button onClick={()=>go('sheet')}>Status sheet</button>}
      <button className="sr-main" onClick={()=>change('brief')}>{t('Xem đề xuất','Review proposal')} <ArrowRight size={16}/></button>
    </div>}
    {modal&&stage==='intro'&&<Prompt pip={false} title={t('Minh An kiểm tra hợp đồng thế nào?', 'How does Minh An review contracts?')}
      actions={dialogActions(t('Xem thao tác mẫu','Watch demonstration'),()=>change('an'))}>
      <p>{t('Lotus Storage có hai hợp đồng. Hồ sơ nào có thể trình ký hôm nay, hồ sơ nào cần nhắc và nên nhắc ai?',
        'Lotus Storage has two contracts. Which is ready to sign today, and who needs a reminder?')}</p>
      <p>{t('Con trỏ đen phát lại thao tác mẫu của Minh An, chuyên viên Mua sắm. Pip sẽ đợi bạn bấm Bắt đầu rồi mới xử lý hồ sơ thứ hai.',
        'The black cursor replays an example from Minh An in Procurement. Pip waits for you to press Start before checking the second contract.')}</p>
      <small>{t('Dữ liệu và ứng dụng mô phỏng. Không gửi thư ra ngoài.', 'Synthetic records and simulated apps. No external mail.')}</small>
    </Prompt>}
    {modal&&stage==='handoff'&&<Prompt pip title={t('Để mình thử với AR-26009 nhé?', 'Can I try AR-26009?')}
      actions={dialogActions(t('Bắt đầu','Start'),()=>issue({action:'preview'},()=>change('pip')))}>
      <p>{t('An vừa kiểm tra AR-26001. Bản Risk v2 vẫn đang xét nên cần hỏi Mai Linh, dù bản v1 đã duyệt.',
        'An checked AR-26001. Risk v2 is still under review, so Mai Linh needs a follow-up even though v1 cleared.')}</p>
      <p>{t('Mình sẽ dùng con trỏ xanh để kiểm tra hợp đồng mở rộng và chỉ bạn nguồn của từng kết luận.',
        'Follow the blue cursor as I check the expansion contract and show the sources behind each decision.')}</p>{failure}
    </Prompt>}
    {modal&&stage==='brief'&&<Prompt pip title={t('Theo dõi mỗi sáng lúc 8 giờ', 'Check every morning at 8')}
      actions={dialogActions(t('Xác nhận và mở Canvas','Confirm & open Canvas'),()=>{change('tracker');setPane({app:'canvas',selected:firstId,detail:false})})}>
      <p>{t('Đối chiếu mọi hợp đồng được xem, kể cả hồ sơ không có tin Teams mới. Ghép Risk theo mã hợp đồng, kiểm tra nhà cung cấp theo mã đăng ký. Xếp hồ sơ chờ lâu lên trước và gắn link nguồn.',
        'Check every accessible agreement, even without new Teams messages. Match Risk by contract ID and the register by vendor ID. Link the sources and sort oldest first.')}</p>
      <p>{t('Sau khi bạn duyệt bảng, chỉ soạn nhắc cho hồ sơ chưa sẵn sàng đã chờ từ 7 ngày. Bạn duyệt và gửi riêng từng thư.',
        'After sheet review, prepare reminders only for unfinished cases waiting at least 7 days. You approve and send each message separately.')}</p>
      <small>{t('Demo dùng Canvas dựng sẵn. Lịch 08:00 ICT chỉ để minh họa.', 'The demo uses a prebuilt Canvas. The 08:00 ICT schedule is illustrative.')}</small>
    </Prompt>}
    {assistant&&<AssistantDrawer close={()=>chat(false)} context={'Supplier Status Tracker · '+titles[app]}
      intro={t('Bạn muốn kiểm tra điều kiện trình ký hay hỏi về hồ sơ đang mở?', 'Ask about the current record or what makes it ready to sign.')}
      view={{page:'workspace',workspaceDemo:'supplier',section:titles[app],agent:JSON.stringify({
        demo:'Supplier Status Tracker',stage,step:watching?beat.caption:undefined,phase:tracker?.phase,
        selected:active.id,draft:visibleDraft?visibleDraft.status:undefined,reminder:'Not ready, waiting at least 7 days. Review sheet, then approve and send each draft internally.',
        totals:terminal?{contracts:all.length,ready:all.filter(r=>r.ready).length,drafts:tracker?.drafts.length}:undefined,
        records:[...new Set([active,...pair])].map(({id,supplier,vendorId,stage,riskHistory,days,status,owner,active})=>({id,supplier,vendorId,stage,riskHistory,days,status,owner,active}))
      }).slice(0,1600)}}
      adopt={next=>location.assign(recorderWorkspaceEnabled?draftCanvas(language,next):openTool(language,'proposal'))}/>}
  </div>
}

function Connect(){
  const {language,t}=useLanguage()
  const [data,set]=useState<CaseRow[]>()
  const [failed,fail]=useState(false)
  const [key,reset]=useState(0)
  useEffect(()=>{
    document.title='Supplier Status Tracker · ATOMS'
    const abort=new AbortController()
    request<CaseRow[]>('learn/supplier/sources?language='+language,undefined,abort.signal)
      .then(rows=>{
        if(![firstId,nextId].every(id=>rows.some(row=>row.id===id)))throw Error('Missing example')
        if(!abort.signal.aborted)set(rows)
      }).catch(()=>{if(!abort.signal.aborted)fail(true)})
    return ()=>abort.abort()
  },[language])
  if(failed)return <div role="alert">{t('Chưa mở được hồ sơ.','Could not load contracts.')} <button onClick={()=>location.reload()}>{t('Thử lại','Retry')}</button></div>
  return data?<Room rows={data} key={key} reset={()=>reset(key+1)}/>:<p role="status">{t('Đang mở Workspace…', 'Opening workspace…')}</p>
}

export function SupplierWorkspace(){
  return <LanguageProvider><Connect/></LanguageProvider>
}
