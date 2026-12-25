import {request} from '../flow'
import type {Context} from '../learn/contracts'
import {agent,run,type Agent} from '../../assistant/agents'
import {remember,restore,type Change} from './work'
import {apps,beginTeaching,expected,freeMode,fresh,independent,isApp,next,standard,startDemo,transition,type Action,type App,type Command,type Plan,type Source,type State,type Verified} from './model'

type Packet=
  | {type:'hello';id:string;app:App}
  | {type:'leave';id:string}
  | {type:'sync';state:State;panes:App[]}
  | {type:'closed'}
  | {type:'action';id:string;epoch:number;revision:number;action:Action}
  | {type:'drive';id:string;revision:number;command:Command}

type Snapshot={invalidAgent?:boolean;savingFailed?:boolean;loadingGuide?:boolean;state?:State;panes:App[];lost:boolean;failed:boolean;single:boolean}

export function roomAddress(){
  const params=new URLSearchParams(location.search)
  const app=params.get('pane')??''
  const key=location.hash.slice(1)
  if(isApp(app)&&/^[a-f0-9-]{36}$/.test(key))return {pane:app,key}
  return {key:crypto.randomUUID()}
}

// Only the tab that opened the room owns a clock, graph checks, or a writable ledger.
// A child can send typed operations. It never sends a replacement snapshot.
export class Room {
  private key:string
  readonly scratch:boolean
  readonly pane?:App
  private id=crypto.randomUUID()
  private channel?:BroadcastChannel
  private children=new Map<string,{app:App;seen:number}>()
  private listeners=new Set<()=>void>()
  private snap:Snapshot={lost:false,failed:false,panes:[],single:false}
  private last=0
  private timer?:number
  private fallback?:number
  private request?:AbortController
  private alive=false
  private replay?:Agent
  private recording?:string
  private runId?:{key:string;id:string}
  private pressing?:Command
  private pending?:{revision:number;id:string;command:Command}
  constructor(){
    const {pane,key}=roomAddress()
    const params=new URLSearchParams(location.search)
    this.scratch=params.get('mode')!=='free'||params.has('scratch')
    this.pane=pane
    this.key=key
  }
  subscribe=(fn:()=>void)=>{
    this.listeners.add(fn)
    return ()=>{this.listeners.delete(fn)}
  }
  snapshot=()=>this.snap
  private show(partial:Partial<Snapshot>){
    this.snap={...this.snap,...partial}
    this.listeners.forEach(fn=>fn())
  }
  private post(packet:Packet){this.channel?.postMessage(packet)}
  private announce(){
    if(this.pane)this.post({type:'hello',id:this.id,app:this.pane})
    else if(this.snap.state)this.post({type:'sync',state:this.snap.state,panes:this.snap.panes})
  }
  private refresh(){
    const panes=apps.filter(app=>Array.from(this.children.values()).some(item=>item.app===app))
    if(panes.join()!==this.snap.panes.join())this.show({panes})
  }
  private quit=()=>{
    if(this.pane)this.post({type:'leave',id:this.id})
    else this.post({type:'closed'})
  }
  private receive=({data:p}:{data:Packet})=>{
    if(!p||!this.alive)return
    if(this.pane){
      if(p.type==='sync'){
        this.last=Date.now()
        if(this.snap.lost||this.snap.state?.revision!==p.state.revision||this.snap.panes.join()!==p.panes.join())
          this.show({state:p.state,lost:false,panes:p.panes})
      }else if(p.type==='closed')this.show({lost:true})
      else if(p.type==='drive'&&p.id===this.id&&!this.snap.lost&&p.revision===this.snap.state?.revision)
        this.press(p.command)
      return
    }
    if(p.type==='hello'&&isApp(p.app)){
      this.children.set(p.id,{app:p.app,seen:Date.now()})
      this.refresh();this.announce()
    }
    if(p.type==='leave'){
      this.children.delete(p.id)
      this.refresh();this.announce()
    }
    if(p.type!=='action')return
    const child=this.children.get(p.id),s=this.snap.state
    if(!child||!s||p.epoch!==s.epoch)return
    const a=p.action
    if(a.kind==='work'){
      this.commit({...a,tab:child.app})
    }else if(a.kind==='do'){
      if(a.actor!=='user'&&(this.pending?.id!==p.id||p.revision!==s.revision||this.pending.command!==a.op))return
      this.commit({...a,tab:child.app})
    }else if(['invoice','transfer'].includes(a.kind)&&p.revision===s.revision&&s.teaching?.active){
      this.commit(a)
    }else if(['start','control','speed','reset','retry'].includes(a.kind)&&p.revision===s.revision&&s.guide){
      this.commit(a)
    }
  }
  start=()=>{
    this.alive=true
    this.last=Date.now()
    try{
      this.channel=new BroadcastChannel('atoms.workspace.'+this.key)
      this.channel.onmessage=this.receive
    }catch{this.show({single:true,lost:!!this.pane})}
    window.addEventListener('pagehide',this.quit)
    if(this.pane)this.announce()
    else if(!this.snap.state){
      const mode=new URLSearchParams(location.search).get('mode')
      if(mode==='teach'){
        this.show({state:beginTeaching()})
        this.announce()
      }else if(mode==='free'){
        const last=restore(this.scratch)
        this.show({state:independent(last?.work,last?.app)})
        this.announce()
      }else this.load()
    }
    this.timer=window.setInterval(()=>{
      if(this.pane){
        if(Date.now()-this.last>8500)this.show({lost:true})
        this.announce()
      }else{
        for(const [id,peer] of this.children)if(Date.now()-peer.seen>9000)this.children.delete(id)
        this.refresh()
      }
    },2000)
    return ()=>{
      this.alive=false
      window.removeEventListener('pagehide',this.quit)
      this.quit()
      window.clearInterval(this.timer);window.clearTimeout(this.fallback)
      this.channel?.close();this.request?.abort()
    }
  }
  togglePractice=()=>{
    if(this.pane||this.snap.loadingGuide)return
    const s=this.snap.state
    if(!s||s.status==='checking')return
    if(!s.guide&&s.source.revision==='local'){this.load();return}
    this.commit({kind:'guide',enabled:!s.guide})
  }
  work=(change:Change)=>this.send({kind:'work',tab:this.pane??'main',change})
  capture=(app?:'database'|'messages')=>{
    if(this.pane||this.snap.loadingGuide)return
    this.load(true,app)
  }
  private load(teaching=false,app?:'database'|'messages'){
    this.show({loadingGuide:true,failed:false})
    const task=new AbortController()
    this.request=task
    const params=new URLSearchParams(location.search)
    const saved=params.get('agent'),recording=params.get('recording')
    void request<Source>('learn/workspace/orders',undefined,task.signal).then(async source=>{
      if(task.signal.aborted)return
      if(source.orders.length<2)throw Error('Insufficient samples')
      if(recording&&!this.snap.state){
        const {job,catalog}=await request<Context>('learn/context',undefined,task.signal)
        if(task.signal.aborted)return
        if(!job?.factory||job.id!==recording||job.phase!=='APPLIED'||catalog.revision!==source.revision)throw Error('409')
        this.recording=recording
        this.show({state:{...fresh(source),recipe:job.factory.recipe,round:'challenge',
          status:'ready',control:'pause'},loadingGuide:false})
        this.announce()
        return
      }
      if(saved&&!this.snap.state){
        const current=await agent(saved,task.signal)
        if(task.signal.aborted)return
        if(!current.recipe||current.revision!==source.revision)throw Error('409')
        this.replay=current
        this.show({state:{...fresh(source),agentId:current.id,recipe:current.recipe,round:'challenge',
          status:'ready',control:'pause'},loadingGuide:false})
        this.announce()
        return
      }
      this.show({loadingGuide:false})
      if(teaching){
        this.commit({kind:'capture',source})
        if(app)this.perform(app)
      }
      else if(this.snap.state)this.commit({kind:'guide',enabled:true,source})
      else {
        const state=startDemo(source)
        if(state.practice.length<2)throw Error('Insufficient invoices')
        this.show({state})
      }
      this.announce()
    }).catch(()=>{
      if(task.signal.aborted)return
      this.show({state:this.snap.state??independent(),failed:true,invalidAgent:!!saved||!!recording,loadingGuide:false})
      this.announce()
    })
  }
  url(app:App){
    const url=new URL(location.href)
    url.searchParams.set('pane',app);url.hash=this.key
    return url.href
  }
  send=(a:Action)=>{
    const s=this.snap.state
    if(!s||this.snap.lost||(!s.guide&&!['work','guide','do','transfer','invoice','finishTeaching'].includes(a.kind)))return
    if(this.pane)this.post({type:'action',id:this.id,epoch:s.epoch,revision:s.revision,action:a})
    else this.commit(a)
  }
  attach=(item:Agent,fingerprint:string)=>{
    if(this.pane||!item.recipe)return
    this.commit({kind:'bind',id:item.id,fingerprint,source:item.revision,recipe:item.recipe})
    if(this.snap.state?.agentId===item.id)this.replay=item
  }
  private commit(action:Action){
    const current=this.snap.state
    if(!current)return
    const state=transition(current,action)
    if(state===current)return
    window.clearTimeout(this.fallback);this.pending=undefined
    const leaveRecording=this.recording&&(freeMode(state)||state.agentId||state.round==='lesson'||state.round==='teach')
    if(freeMode(state)!==freeMode(current)||state.agentId!==current.agentId||leaveRecording){
      const url=new URL(location.href)
      if(leaveRecording){
        this.recording=undefined
        url.searchParams.delete('recording')
      }
      if(state.agentId)url.searchParams.set('agent',state.agentId)
      else {
        url.searchParams.delete('agent')
        this.replay=undefined
      }
      if(!freeMode(state))url.searchParams.delete('mode')
      else {
        url.searchParams.set('mode','free')
        if(this.scratch)url.searchParams.set('scratch','1')
      }
      history.replaceState(history.state,'',url)
    }
    const savingFailed=!state.teaching&&(freeMode(state)||action.kind==='work'||action.kind==='reset')?
      !remember(state.work,state.app,this.scratch):this.snap.savingFailed
    this.show({state,savingFailed});this.announce()
    if(state.epoch!==current.epoch)this.request?.abort()
    if(state.guide&&state.status==='planning'&&(current.status!=='planning'||state.epoch!==current.epoch))
      void this.plan(state)
    if(state.status==='checking'&&current.status!=='checking')void this.check(state)
  }
  private async plan(s:State){
    // Only the owner requests one bounded plan. Arbitrary text, SQL and sheet edits stay in this room.
    const task=new AbortController()
    this.request=task
    try{
      const value=await request<Plan>('learn/workspace/plan',{
        revision:s.source.revision,job:this.recording,message:s.message,demonstration:s.recipe.length?s.recipe:standard,
        duplicate:s.rows.some(r=>r.row.invoice===s.message.invoice)
      },task.signal)
      if(!task.signal.aborted)this.commit({kind:'planned',value,epoch:s.epoch})
    }catch(e){
      if(!task.signal.aborted&&s.epoch===this.snap.state?.epoch)
        this.commit({kind:'error',reason:(e as Error).message==='409'?'stale':'planner'})
    }
  }
  private async check(s:State){
    const task=new AbortController()
    this.request=task
    try{
      const verified=await request<Verified>('learn/workspace/check',{
        revision:s.source.revision,steps:s.steps,message:s.message,row:expected(s),
        run:s.entries.some(e=>e.actor==='user')?undefined:s.plan?.requestId
      },task.signal)
      if(s.agentId&&!task.signal.aborted){
        if(this.replay?.id!==s.agentId||s.steps.join(',')!==this.replay.recipe?.join(','))throw Error('422')
        const key=s.epoch+':'+verified.fingerprint
        if(this.runId?.key!==key)this.runId={key,id:crypto.randomUUID()}
        const result=await run(this.replay,{batch:'sample',message:s.message},this.runId.id)
        if(!result.receipt||result.rows.length!==1||result.rows[0].delta!==verified.row.delta)throw Error('422')
      }
      if(!task.signal.aborted&&s.epoch===this.snap.state?.epoch)this.commit({kind:'checked',value:verified})
    }catch(e){
      if(!task.signal.aborted&&s.epoch===this.snap.state?.epoch){
        const code=(e as Error).message
        this.commit({kind:'error',reason:code==='409'?'stale':code==='422'?'mismatch':'network'})
      }
    }
  }
  perform=(op:Command,text?:string)=>{
    const guided=this.pressing===op
    this.send({kind:'do',op,tab:this.pane??'main',text,
      actor:guided?(this.snap.state?.round==='lesson'?'tour':'pa'):'user'})
  }
  private press(command:Command){
    const control=document.querySelector<HTMLButtonElement>('[data-work="'+command+'"]')
    if(!control||control.disabled){
      if(!this.pane)this.commit({kind:'error',reason:'mismatch'})
      return
    }
    this.pressing=command
    try{control.click()}finally{this.pressing=undefined}
  }
  advance=(revision:number)=>{
    const state=this.snap.state
    if(!state||revision!==state.revision||this.pane||!this.alive)return
    const command=next(state)
    if(!command||state.demo==='watching'&&command==='another')return
    const peer=Array.from(this.children).find(([,child])=>child.app===state.app)
    if(!peer||isApp(command)||command==='another'){this.press(command);return}
    this.pending={revision,id:peer[0],command}
    this.post({type:'drive',...this.pending})
    // Hidden tabs may be frozen by the browser. The same control in the main window
    // handles the step once, and a delayed acknowledgement cannot repeat it.
    window.clearTimeout(this.fallback)
    this.fallback=window.setTimeout(()=>{
      if(this.alive&&this.snap.state?.revision===revision&&this.pending?.revision===revision)this.press(command)
    },550)
  }
}
