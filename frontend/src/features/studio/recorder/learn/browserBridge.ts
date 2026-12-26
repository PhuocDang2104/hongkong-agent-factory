import {useCallback,useEffect,useRef,useState} from 'react'
import {recorderSession} from '../flow'

export type Feed='fixed'|'rest'|'sheets'|'excel'|'factory'
export type Step={kind:'fill'|'select'|'check'|'click';label:string;value?:string;column?:string}
export type Recipe={recording:string;source:Feed;schema_id:string;steps:{kind:Step['kind'];column:string|null}[]}
export type Saved={name:string;id:string;origin:string;steps:Step[];recipe:Recipe;shared?:boolean}
export type DirectEdit={field:number;evidence:number;key:string;value:string}
export type DirectTask={
  stage:'source'|'target'|'review'|'approve'|'running';goal:string;source?:string;target?:string
  excerpts:string[];fields:{label:string;line:number;row:string[];current:string;options:string[]}[];edits:DirectEdit[]
}
export type Snapshot={
  version:string;phase:'idle'|'armed'|'recording'|'review'|'queued'|'running'|'finished'|'error'|'direct'
  direct?:DirectTask;directResult?:boolean
  id?:string;origin?:string;done:number;steps:Step[];agents:Saved[];reason?:string
}

function send<T>(request:object,timeout=3500){
  return new Promise<T>((resolve,reject)=>{
    const id=crypto.randomUUID()
    function clear(){
      clearTimeout(timer)
      window.removeEventListener('message',listen)
    }
    function listen(e:MessageEvent){
      if(e.source!==window||e.origin!==location.origin||e.data?.channel!=='atoms.extension.1'||e.data.id!==id)return
      clear()
      if(e.data.reply?.ok)resolve(e.data.reply.value)
      else reject(Error(e.data.reply?.reason??'missing'))
    }
    const timer=window.setTimeout(()=>{clear();reject(Error('missing'))},timeout)
    window.addEventListener('message',listen)
    window.postMessage({channel:'atoms.web.1',id,request},location.origin)
  })
}

// A hint for planning, never a grant to control the tab or read recorded steps.
export async function browserMode(){
  try{
    const state=await send<unknown>({op:'capabilities'},450)
    if(state==='connected'||state==='recorded'||state==='busy')return state
  }catch{ /* No compatible extension on this page. */ }
  return 'unknown'
}

export type Device={protocol:0|2;recordings:{fingerprint:string;purpose:string;feed:Feed;schema_id:string;
  columns:string[];actions:Step['kind'][]}[]}
export function executionMessage<T>(op:'inventory'|'launch'|'watch'|'cancelRun',details:object={},timeout=3500){
  return send<T>({op,session:recorderSession(),...details},timeout)
}
export async function browserInventory(){
  type State={browser:'connected'|'recorded'|'busy'|'unknown';device:Device}
  try{
    const result=await executionMessage<State>('inventory',{},650)
    if(result.device?.protocol===2)return {device:result.device,browser:result.browser}
  }catch{ /* Older extensions expose the read-only availability hint only. */ }
  return {browser:await browserMode(),device:{protocol:0,recordings:[]} as Device}
}

export function useExtension(watching:boolean){
  const [online,detect]=useState<boolean>()
  const [status,set]=useState<Snapshot>()
  const [busy,wait]=useState(false)
  const [problem,report]=useState('')
  const counter=useRef(0)
  const refresh=useCallback(async()=>{
    const n=++counter.current
    try{
      const data=await send<Snapshot>({op:watching?'status':'ping'},online?700:1600)
      if(n!==counter.current)return
      detect(!!data.version)
      report(old=>old==='busy'?'':old)
      if(watching)set(old=>JSON.stringify(old)===JSON.stringify(data)?old:data)
    }catch(error){
      if(n!==counter.current)return
      const occupied=(error as Error).message==='busy'
      detect(occupied);set(undefined)
      if(occupied)report('busy')
    }
  },[watching,online])
  useEffect(()=>{
    void refresh()
    const timer=window.setInterval(refresh,watching&&online?850:3200)
    window.addEventListener('focus',refresh)
    return ()=>{counter.current++;window.clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[refresh,watching,online])
  const command=async(op:string,body:object={})=>{
    if(busy)throw Error('busy')
    wait(true);report('')
    try{
      await send({op,...body})
      await refresh()
    }catch(error){report((error as Error).message);throw error}
    finally{wait(false)}
  }
  return {online,status,busy,problem,command,refresh}
}
export type BrowserLink=ReturnType<typeof useExtension>
