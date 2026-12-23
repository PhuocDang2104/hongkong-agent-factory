import { useEffect, useRef, useState } from 'react'
import { CircleStop, LoaderCircle, Mic, Square, Volume2, X } from 'lucide-react'
import { useLanguage } from '../../language'
import { request } from '../flow'
import { audioBytes, canSpeak, waveBlob } from './media'
import { clock } from './contracts'
import { microphone, MAX_VOICE, type Microphone } from './microphone'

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
      const value=await request<{audio:string}>('learn/speak',{text,locale:language,consent:true},signal)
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
      {playing||task.working?t('Dừng đọc','Stop audio'):t('Đọc bằng giọng AI · OpenAI','Read with AI voice · OpenAI')}
    </button>
    {task.failed&&<span role="alert">{t('Chưa phát được âm thanh.','Audio unavailable.')}</span>}
  </div>
}

export function Dictation({disabled,insert}:{disabled:boolean;insert:(text:string)=>void}) {
  const {t,language}=useLanguage()
  const [asking,ask]=useState(false)
  const [on,toggle]=useState(false)
  const [clip,save]=useState<Blob>()
  const [transcript,edit]=useState<string>()
  const [options,choose]=useState<string[]>([])
  const [uncertain,check]=useState(false)
  const numbers=transcript?.match(/\d+(?:[.,]\d+)*/g)
  const [url,attach]=useState('')
  const [elapsed,time]=useState(0)
  const task=useAudioTask()
  const rec=useRef<Microphone|undefined>(undefined)
  const generation=useRef(0)
  const timer=useRef<number|undefined>(undefined)
  function release() {
    generation.current++
    rec.current?.stop(true)
    rec.current=undefined
    window.clearInterval(timer.current)
  }
  function clear() {
    release();task.cancel();toggle(false);ask(false);save(undefined);time(0);edit(undefined);check(false);choose([])
  }
  useEffect(()=>{
    window.addEventListener('pagehide',clear)
    return ()=>{window.removeEventListener('pagehide',clear);release()}
  },[])
  useEffect(()=>{
    if(!clip){attach('');return}
    const object=URL.createObjectURL(clip)
    attach(object)
    return ()=>URL.revokeObjectURL(object)
  },[clip])
  useEffect(()=>{if(disabled)clear()},[disabled])
  async function start() {
    clear()
    const token=generation.current
    ask(true)
    try {
      const fail=()=>{clear();task.fail(true)}
      const device=await microphone(()=>token!==generation.current,blob=>{
        if(token!==generation.current)return
        window.clearInterval(timer.current)
        rec.current=undefined
        toggle(false);save(blob)
      },fail)
      if(!device||token!==generation.current){device?.stop(true);return}
      rec.current=device
      toggle(true);ask(false)
      const start=performance.now()
      timer.current=window.setInterval(()=>{
        const ms=performance.now()-start
        time(ms)
        if(ms>=MAX_VOICE*1000)rec.current?.stop()
      },240)
    }catch {
      if(token===generation.current){clear();task.fail(true)}
    }
  }
  function transcribe() {
    if(!clip)return
    void task.run(async signal=>{
      const audio=await audioBytes(clip)
      const result=await request<{text:string;uncertain?:boolean;alternative?:string}>('learn/listen',{
        consent:true,locale:language,audio,format:clip.type.split('/')[1],
      },signal)
      if(!result.text.trim())throw Error('NO_WORDS')
      if(!signal.aborted){
        if(result.alternative){choose([result.text,result.alternative]);edit('')}
        else {edit(result.text);check(!!result.uncertain)}
      }
    })
  }
  if(!canSpeak()) return null
  return <div className="lr-dictation">
    {!clip&&!asking&&<button type="button" className={'lr-icon'+(on?' lr-recording':'')} disabled={disabled}
      aria-label={on?t('Dừng ghi âm','Stop microphone'):t('Ghi âm câu trả lời','Record a voice note')}
      title={t('Ghi tối đa 25 giây để xem lại trước khi gửi','Record up to 25 seconds for review')}
      onClick={()=>on?rec.current?.stop():void start()}>{on?<CircleStop/>:<Mic/>}</button>}
    {(clip||asking||on||task.failed)&&<div className="lr-mic-review">
      <button type="button" className="lr-icon" aria-label={t('Hủy ghi âm','Discard voice note')} onClick={clear}><X/></button>
      {task.failed?<p role="alert">{t('Chưa nhận được giọng nói. Kiểm tra mic hoặc nhập bằng bàn phím nhé.',
        'Could not read your voice. Check the microphone or type instead.')}</p>
        :asking?<span>{t('Đang chờ quyền mic…','Waiting for microphone…')}</span>
        :on?<span className="lr-hot" role="status">{t('Đang ghi âm','Recording audio')} · {clock(elapsed)} / 00:25</span>
        :<><audio src={url} controls/>
          {transcript===undefined?<><button type="button" onClick={transcribe} disabled={task.working}>
            {task.working?t('Đang chép…','Transcribing…'):t('Gửi OpenAI để chép lời','Transcribe with OpenAI')}</button>
            <small>{t('Câu có số có thể được OpenAI nghe lại lần hai. Bạn kiểm tra lời trước khi gửi.',
              'OpenAI may check numbers in a second audio pass. Review your words before sending.')}</small></>:
          <>
            {options.length>0&&<>
              <p role="status">{t('Mình nghe ra hai kết quả khác nhau. Bạn chọn câu đúng hoặc gõ lại nhé.',
                'The two readings disagree. Which one did you mean? Choose one or type a correction.')}</p>
              {options.map(option=><button type="button" className="lr-heard" key={option} onClick={()=>{edit(option);choose([])}}>{option}</button>)}
            </>}
            {uncertain&&<p role="status">{t('Có từ chưa rõ, bạn nghe lại nhé.','Some words may be unclear. Please listen again.')}</p>}
            {transcript&&<b>{numbers?.length?t('Kiểm tra số','Check numbers')+' · '+numbers.join(' · '):
              t('Kiểm tra điều kiện và từ phủ định','Check conditions and negations')}</b>}
            <textarea aria-label={t('Sửa lời nhận dạng','Edit transcript')} rows={3} value={transcript}
              onChange={e=>{edit(e.target.value);choose([])}} maxLength={900}/>
            <button type="button" disabled={!transcript.trim()} onClick={()=>{insert(transcript.trim());clear()}}>
              {t('Dùng lời đã kiểm tra','Use reviewed transcript')}</button>
          </>}
        </>}
    </div>}
  </div>
}
