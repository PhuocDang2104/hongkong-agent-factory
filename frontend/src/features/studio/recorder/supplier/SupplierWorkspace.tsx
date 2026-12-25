import {lazy,Suspense,useCallback,useEffect,useState} from 'react'
import {ArrowRight,Database,Mail as MailIcon,MessageSquare,MessagesSquare,Sheet,ShieldCheck,Workflow} from 'lucide-react'
import {AssistantDrawer} from '../../assistant/AssistantDrawer'
import {draftCanvas,openTool} from '../../assistant/agents'
import {recorderWorkspaceEnabled} from '../../deployment'
import {LanguageProvider,useLanguage} from '../../language'
import {preference} from '../../preference'
import {request} from '../flow'
import {BrowserFrame} from '../workspace/BrowserFrame'
import {DemoGuide} from '../workspace/Guide'
import {AgentHandoff,Completion,DemoIntro} from '../workspace/WalkthroughIntro'
import {Pointer,useStepPlayback} from '../workspace/Playback'
import type {Thread} from './AssistantWalkthrough'
import {Results,ReviewPanel,type Panel} from './Guide'
import {Mail} from './Mail'
import {Sources} from './Sources'
import {Teams,type Message} from './sourceTeams'
import {StatusSheet,useWorkbook} from './StatusSheet'
import {apps,firstId,nextId,type App,type CaseRow} from './types'
import {example,walkthrough,type Action} from './walkthrough'
import {useTracker} from './useTracker'
import '../workspace/apps.css'
import '../workspace/player.css'
import '../workspace/work.css'
import './room.css'
import './outputs.css'

const Canvas=lazy(()=>import('./Canvas'))

type Stage='intro'|'lesson'|'handoff'|'planning'|'replay'|'complete'
type Location={app:App;selected:string;detail:boolean}
const icons={teams:MessageSquare,ariba:Database,risk:ShieldCheck,suppliers:Sheet,sheet:Sheet,gmail:MailIcon,canvas:Workflow}
const titles={teams:'Teams',ariba:'SAP Ariba',risk:'Risk',suppliers:'Excel',sheet:'Sheets',gmail:'Gmail',canvas:'Canvas'}
const sources=apps.filter(id=>id!=='gmail'&&id!=='canvas')
const paneParam=new URLSearchParams(location.search).get('pane')
const linked=sources.find(app=>app===paneParam)

function Room({rows,reset}:{rows:CaseRow[];reset:()=>void}){
  const {language,t}=useLanguage()
  const {issue,error,busy,session,retry}=useTracker()
  const [stage,change]=useState<Stage>(linked?'complete':'intro')
  const [index,step]=useState(0)
  const [recipe,record]=useState<Action[]>([])
  const [subjectId,process]=useState(firstId)
  const [panel,show]=useState<Panel>()
  const [pane,setPane]=useState<Location>(()=>({
    app:linked??'teams',detail:false,selected:new URLSearchParams(location.search).get('ref')??firstId,
  }))
  const [completed,finish]=useState<string[]>(()=>linked?new URLSearchParams(location.search).getAll('row'):[])
  const [inspecting,inspect]=useState(false)
  const [missing,block]=useState(false)
  const workbook=useWorkbook()
  const [thread,saveThread]=useState<Thread>({turns:[],draft:'',manual:false})
  const [edits,edit]=useState<Record<string,string>>({})
  const [sent,send]=useState<Message[]>([])
  const [drafts,write]=useState<Record<string,string>>({})
  const start=useCallback(()=>change('lesson'),[])
  const tracker=session?.tracker
  const planning=stage==='planning'
  const watching=stage!=='complete'
  const playing=stage==='lesson'||stage==='replay'
  const agent=stage==='replay'||planning||stage==='handoff'
  const all=session?.records??rows
  const byId=(id:string)=>all.find(row=>row.id===id)
  const subject=byId(subjectId)!
  const pair=[byId(firstId)!,byId(nextId)!]
  const checked=completed.flatMap(id=>byId(id)??[])
  const remaining=all.filter(row=>!completed.includes(row.id))
  const reviewAll=!!tracker&&(inspecting||tracker.phase!=='preview')
  const sheetRows=reviewAll?all:checked
  const beats=walkthrough(subject,stage==='replay'?recipe:example,agent,t)
  const beat=beats[index]
  const target=playing?beat.op:undefined
  const {app,selected,detail}=playing?{app:beat.app,selected:subject.id,detail:beat.detail}:pane
  const active=byId(selected)??subject
  const issueVisible=error||missing
  const line=checked.length+2
  const close=()=>show(undefined)

  function advance(version:number){
    if(!playing||version!==index)return
    // Do not silently advance if a source failed to render the actual action target.
    if(!document.querySelector('.wk-stage [data-work="'+beat.op+'"]')){block(true);return}
    if(stage==='lesson'&&beat.action)record([...recipe,beat.action])
    if(beat.action!=='save'){step(index+1);return}
    finish([...completed,subject.id])
    setPane({app:'sheet',selected:subject.id,detail:false})
    step(0)
    if(stage==='lesson')change('handoff')
    else{change('complete');show('results')}
  }
  const {marker,rest}=useStepPlayback({op:target,revision:index,playing:playing&&!issueVisible,agent,advance,
    explain:beat.explain,ms:beat.ms,body:beat.body,step:beat.step})
  const explain=rest?.explain??beat.explain

  function begin(row:CaseRow){
    close()
    inspect(false)
    process(row.id)
    setPane({app:'teams',selected:row.id,detail:false})
    step(0)
    if(session){change('replay');return}
    change('planning')
    // Start releases a preview only. Bind the recorded actions to the server's reconciled record.
    issue({action:'preview'},next=>{
      if(!next.records.some(item=>item.id===row.id)){block(true);return}
      change('replay')
    })
  }
  const navigate=(app:App,id=selected,detail=false)=>setPane({app,selected:id,detail})
  function go(tab:App,id=selected,open=false){
    if(busy||watching)return
    if(tab==='canvas'){location.hash='canvas';return}
    if(location.hash==='#canvas')history.replaceState(history.state,'',location.pathname+location.search)
    navigate(tab,id,open)
  }
  useEffect(()=>{
    if(!session||watching)return
    const sync=()=>{
      if(location.hash==='#canvas'){
        show(undefined);inspect(true);setPane(p=>({...p,app:'canvas'}))
      }else setPane(p=>p.app==='canvas'?{...p,app:'sheet'}:p)
    }
    window.addEventListener('hashchange',sync)
    return ()=>window.removeEventListener('hashchange',sync)
  },[session,watching])
  function leaveCanvas(tab:App,id:string){
    history.replaceState(history.state,'',location.pathname+location.search)
    navigate(tab,id)
  }
  function restart(){
    history.replaceState(history.state,'',location.pathname+location.search)
    reset()
  }
  const pageTitles={teams:t('Trò chuyện','Chat'),ariba:t('Hợp đồng','Contracts'),risk:t('Thẩm định','Assessments'),
    suppliers:t('Nhà cung cấp','Supplier list'),sheet:t('Trạng thái hợp đồng','Status sheet'),gmail:t('Thư nháp','Drafts'),canvas:'Supplier Status Tracker'}
  const paths={teams:'chat/procurement-risk',ariba:'contracts',risk:'assessments',suppliers:'workbooks/suppliers',sheet:'workbooks/status',gmail:'drafts',canvas:'tracker'}
  const url=(id:App)=>titles[id].toLowerCase().replace('sap ','')+'.atoms.test/'+paths[id]+
    (app===id&&detail?'/'+selected.toLowerCase():'')
  const detached=(id:App)=>{
    if(id==='gmail')return ''
    const params=new URLSearchParams({view:'workspace',demo:'supplier',lang:language,pane:id,ref:selected})
    for(const row of sheetRows)params.append('row',row.id)
    return '/?'+params
  }
  const summary=t('Nếp đã học '+recipe.length+' thao tác từ '+firstId+'. Tiếp theo, con trỏ xanh ngọc sẽ cho thấy cách Nếp kiểm tra '+nextId+' của cùng nhà cung cấp.',
    'Nếp learned '+recipe.length+' actions from '+firstId+'. Follow the teal cursor as Nếp checks '+nextId+' for the same supplier.')
  const result=byId(completed.at(-1)??firstId)!
  const visibleDraft=app==='gmail'&&(tracker?.drafts.find(d=>d.id===selected)??tracker?.drafts[0])
  const tabs:App[]=tracker?.drafts.length?[...sources,'gmail']:sources
  const status=issueVisible?'blocked':planning?'planning':playing||stage==='intro'?'working':'finished'
  const body=planning?t('Đang áp dụng các bước đã học cho '+subject.id+'.','Applying the learned steps to '+subject.id+'.'):rest?.body??beat.body
  const actions=tracker?.drafts.length?'gmail':tracker?.phase==='review'?'sheet':'canvas'
  if(app==='canvas'&&session)return <Suspense fallback={<p role="status">{t('Đang mở Canvas…','Opening Canvas…')}</p>}>
    <Canvas session={session} go={go} busy={busy} thread={thread} save={saveThread}
      error={error} recover={retry??restart}
      extend={(reminderDays,after)=>issue({action:'extend',reminderDays},after)}
      run={()=>issue({action:'run'},()=>leaveCanvas('sheet',firstId))}/>
  </Suspense>
  const frame=<BrowserFrame<App> current={app} apps={tabs} name={id=>titles[id]} title={id=>pageTitles[id]} url={url}
      invalidAddress={t('Chọn một ứng dụng trong danh sách tab.','Choose an app from the tab list.')}
      target={target} icons={icons} go={tab=>go(tab)} pause={()=>{}} ask={()=>show('assistant')}
      restart={()=>show('reset')} pane={linked&&app!=='canvas'?app:undefined}
      detach={linked?undefined:detached} watching={watching} complete={!watching} busy={busy}
      nav={watching?<DemoGuide marker={marker} agent={agent} planning={planning} handoff={stage==='handoff'}
        visible={!issueVisible&&(planning||explain)} app={app} line={line} target={rest?.op??target} step={rest?.step??beat.step} body={body}/>:
        !linked&&<>
          {actions!=='canvas'&&actions!==app&&<button className="wk-practice" onClick={()=>go(actions)}>{pageTitles[actions]}</button>}
          <Results show={show} canChallenge={!!remaining.length&&tracker?.phase==='preview'}/>
        </>}>
      {app==='teams'?<Teams row={active} rows={all} completed={checked} watching={watching} copied={target==='ariba'}
        select={id=>go('teams',id)} open={id=>go('ariba',id,true)}
        sent={sent} send={text=>send([...sent,{thread:active.id,at:Date.now(),id:crypto.randomUUID(),text}])}
        draft={drafts[active.id]??''} saveDraft={text=>write({...drafts,[active.id]:text})}/>:
      app==='sheet'?<StatusSheet workbook={workbook} rows={sheetRows} selected={selected} pending={playing?subject:undefined} op={target}
        select={id=>go('sheet',id)} busy={busy} visit={(source,id)=>go(source,id,true)}
        canvas={session&&!watching?()=>go('canvas'):undefined} mail={tracker?.drafts.length?()=>go('gmail'):undefined}
        review={tracker?.phase==='review'?()=>issue({action:'review'},next=>{
          const first=next.tracker.drafts[0]
          if(first)navigate('gmail',first.id)
          else go('canvas')
        }):undefined}/>:
      app==='gmail'?<Mail drafts={tracker?.drafts??[]} rows={all} selected={selected} select={id=>go('gmail',id)}
        busy={busy} edits={edits} edit={(text,id)=>edit({...edits,[id]:text})} sheet={()=>go('sheet')}
        decide={(action,id,body)=>issue({action,id,body},()=>{
          edit(previous=>{const rest={...previous};delete rest[id];return rest})
          navigate('gmail',id)
        })}/>:
      app!=='canvas'&&<Sources app={app} selected={selected} rows={all} detail={detail} watching={watching}
        open={id=>go(app,id,true)} back={()=>go(app)} visit={(source,id)=>go(source,id,true)}/>}
    </BrowserFrame>

  return <div className="wk supplier-room" data-theme={preference('theme')==='dark'?'dark':'light'}
    data-stage={stage} data-phase={tracker?.phase} data-active={app} data-guide="true" data-state={status}
    data-control={playing?'play':'manual'} data-round={stage==='intro'||stage==='lesson'||stage==='handoff'?'lesson':'replay'}
    data-plan-id={tracker?.runId}>
    {stage==='intro'&&<DemoIntro start={start} demo
      note={t('Con trỏ đen phát lại cách người dùng kiểm tra hợp đồng '+firstId+'. Agent Nếp sẽ học từ bản ghi này rồi tự kiểm tra một hợp đồng khác.',
        'The black cursor replays how a user checks contract '+firstId+'. Nếp will learn from these steps, then check a different contract on its own.')}
      route={<>
        <div><MessagesSquare/><b>Teams</b>{t('Đọc tin nhắn','Read message')}</div><ArrowRight/>
        <div><Database/><b>Ariba · Risk</b>{t('Tra hồ sơ','Check records')}</div><ArrowRight/>
        <div><Sheet/><b>Sheets</b>{t('Ghi kết quả','Record status')}</div>
      </>}
      access={t('Bạn chỉ xem khi demo đang chạy. Nhấn “Bắt đầu” để xem phần 2. Sau đó, bạn có thể tự do khám phá các ứng dụng.',
        'The demo is view-only. Select Start for part 2, then explore the apps freely.')}/>}
    {stage==='handoff'&&<AgentHandoff story={{title:t('Đến lượt Nếp','Nếp takes over'),body:summary}} start={()=>begin(pair[1])} reset={restart}/>}
    {frame}
    {playing&&!issueVisible&&<Pointer marker={marker} rest={rest} op={target} active agent={agent}/>}
    {playing&&<div className="wk-sr" role="status" aria-atomic="true">{explain&&body}</div>}
    {issueVisible&&<div className="wk-stopped" role="alert">
      <b>{t('Demo bị gián đoạn','Demo interrupted')}</b><p>{error||t('Chưa tìm thấy hồ sơ cần kiểm tra.','The target record could not be found.')}</p>
      <button className="wk-primary" onClick={retry??restart}>{retry?t('Thử lại','Retry'):t('Bắt đầu lại','Restart')}</button>
    </div>}
    {panel==='results'&&<Completion href="#canvas" close={close}
      label={t('Nếp · Đã cập nhật bảng','Nếp · Sheet updated')}
      title={t('Đã ghi '+result.id+' vào bảng trạng thái',result.id+' is in the status sheet')}
      body={tracker?.config.gmail?t('Kết quả là '+result.status+'. Mở Canvas để xem quy trình hiện tại.',
        'Status is '+result.status+'. Open Canvas to inspect the current workflow.'):
        t((result.ready?'Hồ sơ đã đủ điều kiện trình ký.':'Trạng thái là '+result.status+'.')+' Trên Canvas, Pip sẽ giúp Nếp soạn thư nhắc và chờ duyệt trước khi gửi.',
        'Status is '+result.status+'. On Canvas, Pip will teach Nếp to draft reminders and wait for approval before sending.')}/>}
    {panel&&panel!=='assistant'&&panel!=='results'&&<ReviewPanel panel={panel} rows={checked} remaining={remaining}
      close={close} reset={restart} challenge={begin}/>}
    {panel==='assistant'&&<AssistantDrawer close={close} context={'Supplier Status Tracker · '+titles[app]}
      intro={t('Bạn muốn kiểm tra điều kiện trình ký hay hỏi về hồ sơ đang mở?', 'Ask about the current record or what makes it ready to sign.')}
      view={{page:'workspace',workspaceDemo:'supplier',section:titles[app],agent:JSON.stringify({
        demo:'Supplier Status Tracker',stage,step:watching?body:undefined,phase:tracker?.phase,
        selected:active.id,draft:visibleDraft?visibleDraft.status:undefined,reminder:tracker?.config.gmail?'Not ready, waiting at least '+tracker.config.reminderDays+' days. Review sheet, then approve and send each draft internally.':'The recorded workflow ends at the status sheet. Ask Workflow Assistant in Canvas to add reminders.',
        totals:session?{contracts:all.length,ready:all.filter(r=>r.ready).length,drafts:tracker?.drafts.length}:undefined,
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
