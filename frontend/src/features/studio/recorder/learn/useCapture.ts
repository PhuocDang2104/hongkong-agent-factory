import { useEffect, useRef, useState } from 'react'
import { createCapture, decode, MAX_FRAMES, MAX_MS, shutdown, snapshot, startDisplay } from './media'
import type { ImageFrame } from './contracts'
import {PrivacyScanner} from '../../privateMedia'
import {watchLiveDom,type DomSample,type DomStatus} from './domTimeline'

type Phase='idle'|'choosing'|'recording'|'paused'|'finishing'|'decoding'|'ready'|'error'
type Source='tab'|'sheet'|'upload'|'sample'
export function useCapture() {
  const [phase,setPhase]=useState<Phase>('idle')
  const [source,setSource]=useState<Source>('tab')
  const [elapsed,time]=useState(0)
  const [stream,connect]=useState<MediaStream>()
  const [url,setUrl]=useState('')
  const [extension,format]=useState('webm')
  const [frames,update]=useState<ImageFrame[]>([])
  const [omitted,exclude]=useState<number[]>([])
  const [progress,report]=useState(0)
  const [error,fail]=useState('')
  const [scanning,setScanning]=useState(false)
  const [dom,setDom]=useState<DomSample[]>([])
  const [domStatus,setDomStatus]=useState<DomStatus>('off')
  const domWatch=useRef<ReturnType<typeof watchLiveDom>>(undefined)
  const recording=useRef(false)
  const scanLock=useRef<AbortSignal|undefined>(undefined)
  const active=useRef<ReturnType<typeof createCapture>|undefined>(undefined)
  const current=useRef(0)
  const local=useRef('')
  const task=useRef<AbortController|undefined>(undefined)
  const started=useRef(0)
  const accumulated=useRef(0)
  const recordingMs=()=>Math.max(0,accumulated.current+(recording.current?performance.now()-started.current:0))
  const live=phase==='recording'||phase==='paused'
  const included=frames.filter(f=>!omitted.includes(f.ms))

  function stopDom(){
    recording.current=false
    domWatch.current?.stop()
    domWatch.current=undefined
  }
  function release() {
    current.current++
    stopDom()
    active.current?.stop(true)
    active.current=undefined
    task.current?.abort()
    scanLock.current=undefined
    if(local.current) URL.revokeObjectURL(local.current)
    local.current=''
  }
  function clear() {
    release()
    setPhase('idle');time(0);fail('');setScanning(false);report(0);connect(undefined)
    setUrl('');update([]);exclude([])
    setDom([]);setDomStatus('off')
    accumulated.current=0
  }
  useEffect(()=>{
    window.addEventListener('pagehide',clear)
    return ()=>{window.removeEventListener('pagehide',clear);release()}
  },[])

  function abort(reason:string) {
    release()
    connect(undefined)
    setPhase('error')
    fail(reason)
  }
  async function processVideo(file:Blob,token:number) {
    if(token!==current.current)return
    stopDom()
    if(file.size>50_000_000 || !file.type.startsWith('video/')) {abort('FORMAT');return}
    active.current=undefined
    connect(undefined)
    setPhase('decoding')
    local.current=URL.createObjectURL(file)
    format(file.type.includes('mp4')?'mp4':'webm')
    const controller=new AbortController()
    task.current=controller
    try {
      const result=await decode(local.current,controller.signal,report)
      if(token!==current.current)return
      setUrl(local.current)
      update(result.frames)
      time(result.length)
      setPhase('ready')
    } catch(reason) {
      if(current.current===token) abort((reason as Error).message)
    }
  }
  function upload(file:File) {
    clear()
    setSource('upload')
    void processVideo(file,current.current)
  }
  async function sample(id:string) {
    clear()
    const token=current.current
    setSource('sample')
    setPhase('decoding')
    task.current=new AbortController()
    try {
      const response=await fetch('/practice-video/'+id+'.webm',{signal:task.current.signal,credentials:'omit'})
      if(!response.ok) throw Error()
      await processVideo(await response.blob(),token)
    } catch {if(token===current.current) abort('SAMPLE')}
  }

  function stop() {
    if(!live)return
    if(phase==='recording')time(recordingMs())
    stopDom()
    if(active.current) {
      setPhase('finishing')
      active.current.stop()
    } else setPhase('ready')
  }
  function pause() {
    if(!live)return
    const next=phase==='recording'
    if(next) {
      accumulated.current=recordingMs()
      time(accumulated.current)
    } else started.current=performance.now()
    recording.current=!next
    domWatch.current?.pause(next)
    active.current?.pause(next)
    setPhase(next?'paused':'recording')
  }
  useEffect(()=>{
    if(phase!=='recording')return
    const timer=window.setInterval(()=>{
      const duration=recordingMs()
      time(duration)
      if(duration>=MAX_MS-300)stop()
    },240)
    return ()=>window.clearInterval(timer)
  },[phase])

  async function start(kind:'sheet'|'tab',withVideo:boolean) {
    clear()
    setSource(kind)
    const token=current.current
    let media:MediaStream|undefined
    if(withVideo || kind==='tab') {
      setPhase('choosing')
      try {
        media=await startDisplay(kind==='sheet')
        if(token!==current.current) {shutdown(media);return}
        active.current=createCapture(media,'video',blob=>void processVideo(blob,token),
          ()=>{if(token===current.current)abort('CAPTURE')})
        connect(media)
      } catch (reason) {
        shutdown(media)
        if(token===current.current){
          const declined=!media&&reason instanceof DOMException&&['NotAllowedError','AbortError'].includes(reason.name)
          abort(declined?'PERMISSION':'DISPLAY')
        }
        return
      }
    }
    started.current=performance.now()
    recording.current=true
    if(kind==='tab'&&media){
      domWatch.current=watchLiveDom(media.getVideoTracks()[0],recordingMs,event=>{
        if(!recording.current||current.current!==token)return false
        setDom(list=>[...list,event])
        return true
      },setDomStatus,true)
    }
    setPhase('recording')
  }
  function toggle(ms:number) {
    if(scanLock.current)return
    exclude(list=>list.includes(ms)?(included.length<MAX_FRAMES?list.filter(n=>n!==ms):list):[...list,ms])
  }
  async function addFrame(video:HTMLVideoElement) {
    if(scanLock.current||included.length>=MAX_FRAMES||frames.length>=30||!task.current)return
    const {signal}=task.current
    const scanner=new PrivacyScanner()
    scanLock.current=signal
    fail('');setScanning(true)
    try{
      const frame=await snapshot(video,signal,scanner)
      if(signal.aborted)return
      if(frames.some(f=>f.ms===frame.ms)){
        exclude(list=>list.filter(ms=>ms!==frame.ms))
      }else update(list=>[...list,frame].sort((a,b)=>a.ms-b.ms))
    }catch{if(!signal.aborted)fail('PRIVATE_FRAME')}
    finally{
      scanner.close()
      if(scanLock.current===signal){scanLock.current=undefined;setScanning(false)}
    }
  }
  const startFailed=phase==='error'&&(error==='PERMISSION'||error==='DISPLAY')
  return {phase,source,elapsed,stream,url,extension,frames,included,progress,error,live,omitted,startFailed,dom,domStatus,
    start,upload,sample,stop,clear,pause,toggle,addFrame,scanning}
}
export type Capture=ReturnType<typeof useCapture>
