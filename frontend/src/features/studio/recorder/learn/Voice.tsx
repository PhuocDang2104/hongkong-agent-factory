import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { Check, LoaderCircle, Mic, Square, Volume2, X } from 'lucide-react'
import { useLanguage } from '../../language'
import {maskLocal} from '../../supplier/privacy'
import { request } from '../flow'
import { audioBytes, canSpeak, waveBlob } from './media'
import { clock } from './contracts'
import { microphone, MAX_VOICE, type Microphone } from './microphone'
import { VoiceWaveform } from './VoiceWaveform'
import './dictation.css'

function useAudioTask() {
  const current=useRef<AbortController|undefined>(undefined)
  const [working,wait]=useState(false)
  const [failed,fail]=useState(false)
  function cancel() {current.current?.abort();current.current=undefined;wait(false);fail(false)}
  useEffect(()=>()=>current.current?.abort(),[])
  async function run(fn:(signal:AbortSignal)=>Promise<void>) {
    if(current.current)return
    current.current=new AbortController()
    const {signal}=current.current
    wait(true);fail(false)
    try {await fn(signal)}
    catch {if(!signal.aborted)fail(true)}
    finally {if(!signal.aborted){wait(false);current.current=undefined}}
  }
  return {run,cancel,failed,working,fail}
}

export function ReadAloud({text,disabled=false}:{text:string;disabled?:boolean}) {
  const {t,language}=useLanguage()
  const task=useAudioTask()
  const [playing,set]=useState(false)
  const player=useRef<HTMLAudioElement|null>(null)
  function release() {
    if(player.current){
      player.current.pause()
      URL.revokeObjectURL(player.current.src)
      player.current=null
    }
  }
  function stop() {release();task.cancel();set(false)}
  useEffect(()=>{stop();return release},[text,language])
  function play() {
    if(playing||task.working){stop();return}
    void task.run(async signal=>{
      const value=await request<{audio:string}>('learn/speak',{text:maskLocal(text),locale:language,consent:true},signal)
      if(signal.aborted)return
      const audio=new Audio(URL.createObjectURL(waveBlob(value.audio)))
      player.current=audio
      audio.onended=stop
      audio.onerror=()=>{stop();task.fail(true)}
      await audio.play()
      if(!signal.aborted)set(true)
    })
  }
  return <div className="lr-audio">
    <button type="button" className="lr-subtle" disabled={disabled&&!playing&&!task.working} onClick={play}>
      {playing?<Square/>:task.working?<LoaderCircle className="lr-spin"/>:<Volume2/>}
      {playing||task.working?t('Dừng đọc','Stop audio'):t('Đọc bằng giọng AI · Model API','Read with AI voice · Model API')}
    </button>
    {task.failed&&<span role="alert">{t('Chưa phát được âm thanh.','Audio unavailable.')}</span>}
  </div>
}

type DictationProps = {
  disabled:boolean
  input:RefObject<HTMLTextAreaElement|null>
  write:Dispatch<SetStateAction<string>>
}

export function Dictation({disabled,input,write}:DictationProps) {
  const {t,language}=useLanguage()
  const [asking,ask]=useState(false)
  const [recording,record]=useState<Microphone>()
  const [clip,save]=useState<Blob>()
  const [options,choose]=useState<string[]>([])
  const [elapsed,time]=useState(0)
  const task=useAudioTask()
  const rec=useRef<Microphone|undefined>(undefined)
  const generation=useRef(0)
  const timer=useRef<number|undefined>(undefined)
  const focusAfterInsert=useRef(false)
  function release() {
    generation.current++
    focusAfterInsert.current=false
    rec.current?.stop(true)
    rec.current=undefined
    window.clearTimeout(timer.current)
  }
  function clear() {
    release();task.cancel();record(undefined);ask(false);save(undefined);time(0);choose([])
  }
  useEffect(()=>{
    window.addEventListener('pagehide',clear)
    return ()=>{window.removeEventListener('pagehide',clear);release()}
  },[])
  useEffect(()=>{if(disabled)clear()},[disabled])
  async function start() {
    clear()
    const token=generation.current
    ask(true)
    try {
      const fail=()=>{if(token===generation.current){clear();task.fail(true)}}
      const device=await microphone(()=>token!==generation.current,blob=>{
        if(token!==generation.current)return
        window.clearTimeout(timer.current)
        rec.current=undefined
        record(undefined);transcribe(blob)
      },fail)
      if(!device||token!==generation.current){device?.stop(true);return}
      rec.current=device
      record(device);ask(false)
      const start=performance.now()
      function tick(){
        const ms=Math.min(performance.now()-start,MAX_VOICE*1000)
        time(ms)
        if(ms>=MAX_VOICE*1000)rec.current?.stop()
        else timer.current=window.setTimeout(tick,1000-ms%1000)
      }
      tick()
    }catch {
      if(token===generation.current){clear();task.fail(true)}
    }
  }
  // The draft stays mounted but hidden until React removes the recording controls.
  useLayoutEffect(()=>{
    if(!focusAfterInsert.current||task.working)return
    focusAfterInsert.current=false
    const field=input.current
    if(!field||disabled)return
    field.focus()
    field.setSelectionRange(field.value.length,field.value.length)
  })
  function insert(words:string) {
    const field=input.current
    if(!field)return
    const limit=field.maxLength
    focusAfterInsert.current=true
    write(draft=>(draft+(/\S$/.test(draft)?' ':'')+words.trim()).slice(0,limit))
    choose([])
  }
  function transcribe(blob:Blob) {
    save(blob)
    void task.run(async signal=>{
      const audio=await audioBytes(blob)
      if(signal.aborted)return
      const result=await request<{text:string;alternative?:string}>('learn/listen',{
        consent:true,locale:language,audio,format:blob.type.split('/')[1],
      },signal)
      if(signal.aborted)return
      if(!result.text.trim())throw Error('NO_WORDS')
      save(undefined)
      if(result.alternative)choose([result.text,result.alternative])
      else insert(result.text)
    })
  }
  if(!canSpeak()) return null
  const discard=t('Hủy ghi âm','Discard voice note')
  const notice=t('Dịch vụ ASR nhận bản ghi âm gốc khi bạn dừng ghi. Chỉ nói dữ liệu giả lập.',
    'The ASR service receives the original audio when recording stops. Only speak synthetic data.')
  const limit=t(`Ghi tối đa ${MAX_VOICE} giây.`,`Record up to ${MAX_VOICE} seconds.`)
  if(recording||asking||task.working)return <div className="lr-dictation lr-listening"
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();clear()}}}>
    {task.working?<div className="lr-transcribing" role="status">
      <LoaderCircle aria-hidden="true"/>{t('Đang chép lời…','Transcribing…')}
    </div>:<>
      {recording?<VoiceWaveform device={recording}/>:<div className="lr-wave" role="status">
        {t('Đang chờ quyền mic…','Waiting for microphone…')}</div>}
      <div className="lr-voice-time" data-active={!!recording} data-ending={elapsed>=(MAX_VOICE-5)*1000}>
        {recording&&<span role="status">{t('Đang ghi âm','Recording audio')}</span>}
        <span role="timer" title={limit}>{clock(elapsed)} <span>/ {clock(MAX_VOICE*1000)}</span></span>
      </div>
    </>}
    <button type="button" key={task.working?'cancel':'discard'} className="lr-discard" autoFocus={!recording}
      aria-label={discard} title={discard} onClick={clear}><X/></button>
    {recording&&<button type="button" className="lr-finish" autoFocus aria-label={t('Dừng ghi âm','Stop microphone')}
      title={t('Dừng và chép lời','Stop and transcribe')} onClick={()=>recording.stop()}><Check/></button>}
    {recording&&<small className="lr-voice-notice">{notice}</small>}
  </div>
  return <div className="lr-dictation">
    {!options.length&&!clip&&<button type="button" className="lr-icon" disabled={disabled}
      aria-label={t('Ghi âm câu trả lời','Record a voice note')} title={limit+' '+notice}
      onClick={()=>void start()}><Mic/></button>}
    {(options.length>0||task.failed)&&<div className="lr-mic-review">
      <button type="button" className="lr-icon" aria-label={discard} autoFocus onClick={clear}><X/></button>
      {task.failed&&!clip&&<p role="alert">{t('Chưa nhận được giọng nói. Kiểm tra mic hoặc nhập bằng bàn phím nhé.',
        'Could not read your voice. Check the microphone or type instead.')}</p>}
      {task.failed&&clip&&<>
        <p role="alert">{t('Chưa chép được lời. Bạn có thể thử lại hoặc ghi âm lại.',
          'Could not transcribe this recording. Try again or record a new one.')}</p>
        <button type="button" onClick={()=>transcribe(clip)}>{t('Thử chép lại','Retry transcription')}</button>
      </>}
      {options.length>0&&<>
        <p role="status">{t('Hai lần nghe cho ra số khác nhau. Bạn chọn câu đúng nhé.',
          'The numbers differ. Which version did you mean?')}</p>
        {options.map(option=><button type="button" className="lr-heard" key={option} onClick={()=>insert(option)}>{option}</button>)}
      </>}
    </div>}
  </div>
}
