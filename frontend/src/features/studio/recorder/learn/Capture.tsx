import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, CloudUpload, Download, Eye, FileSpreadsheet, FileVideo, ImagePlus, LoaderCircle, MonitorPlay, MousePointer2, Pause, Play, Plus, ScanLine, Square, Trash2, Video, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useLanguage } from '../../language'
import { recorderWorkspaceEnabled } from '../../deployment'
import { clock, compareNoteNumbers, describe, nameOf, stamp, type Catalog, type Program, type Proof } from './contracts'
import { canShare, MAX_FRAMES, MAX_MS } from './media'
import type { Capture } from './useCapture'
import type { Teaching } from './session'
import { WorkbookView } from './WorkbookView'
import type { Workbook } from './workbook'
import type { Dialogue } from './useDialogue'
import { VoiceControl, VoiceIssue } from './DialogueView'
import { ProgressSteps, SharedReminder, SharingNotice } from './ScreenView'

const examples = [
  {id:'one',title:['Sự cố chậm phản hồi','Late incident responses'],icon:MonitorPlay},
  {id:'two',title:['Chênh lệch theo lô','Batch differences'],icon:FileSpreadsheet},
  {id:'three',title:['Tổng theo nhà cung cấp','Totals by supplier'],icon:ScanLine},
] as const

export function Home({studio}:{studio:Teaching}) {
  const {capture,voice,go,startRecording,busy:disabled}=studio
  const {t}=useLanguage()
  const destination=recorderWorkspaceEnabled?new URLSearchParams(location.search).get('tool'):null
  const upload=destination==='video'
  const focused=upload||destination==='capture'
  const supported=canShare()
  const [drag,hover]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const start=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(destination==='capture'||capture.startFailed)start.current?.focus()
  },[destination,capture.startFailed])
  function file(value?:File) {
    if(!value||disabled)return
    go('record')
    capture.upload(value)
  }
  return <div className="lr-home">
    <p className="lr-kicker"><MousePointer2/> Skill Recorder</p>
    <h1>{upload?t('Dùng video có sẵn','Use a video'):focused?t('Ghi màn hình','Record screen'):
      t('Làm mẫu cho trợ lý','Teach your assistant')}</h1>
    <p>{t('Thực hiện công việc một lần. Mình sẽ đọc thao tác, hỏi lại chỗ chưa rõ và dựng quy trình để bạn chạy lại.',
      'Show me a task once. I’ll check the steps with you and build a workflow you can run again.')}</p>
    {!focused&&recorderWorkspaceEnabled&&<a className="lr-workspace-link" href={'/?view=workspace&lang='+t('vi','en')}>
      <MonitorPlay/><span><b>{t('Xem PA làm việc trong Workspace','Watch PA in Workspace')}</b>
        <small>{t('Xem người dùng làm mẫu, rồi xem ATOMS tự đối soát một hóa đơn mới.',
          'Watch a user demonstrate the task, then see ATOMS reconcile a different invoice.')}</small></span><ChevronRight/></a>}
    {!focused&&recorderWorkspaceEnabled&&<a className="lr-workspace-free" href={'/?view=workspace&mode=free&lang='+t('vi','en')}>
      {t('Tự dùng Messages, Database và Sheets · Tắt PA','Open Messages, Database and Sheets without PA')} →</a>}
    <div className={'lr-drop'+(drag?' lr-hover':'')} onDragOver={e=>{e.preventDefault();hover(true)}}
      onDragLeave={()=>hover(false)} onDrop={e=>{e.preventDefault();hover(false);file(e.dataTransfer.files[0])}}>
      <div className="lr-dropmain">
        <div className="lr-art" aria-hidden="true">
          <div className="lr-sheetart"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
          <div className="lr-cursor"><MousePointer2/></div>
          <div className="lr-rec-badge"><span/>REC</div>
        </div>
        <div className="lr-actions">
          {!upload&&<button ref={start} disabled={disabled||!supported} className="lr-primary lr-start" data-recorder-dom=""
            aria-describedby="lr-share-notice" onClick={()=>startRecording('tab')}><Video/>{t('Bắt đầu ghi','Start recording')}</button>}
          <button className={upload?'lr-primary':undefined} disabled={disabled} onClick={()=>input.current?.click()}><CloudUpload/>{t('Tải video lên','Upload video')}</button>
        </div>
        <span>{t('Hoặc thả video vào đây · MP4, WebM · tối đa 2 phút, 50 MB',
          'Or drop a video here · MP4, WebM · up to 2 minutes, 50 MB')}</span>
        {capture.startFailed&&<p className="lr-share-hint" role="status">
          {capture.error==='PERMISSION'
            ?t('Chưa bắt đầu ghi. Để thử lại, chọn một tab hoặc cửa sổ rồi bấm Chia sẻ.',
              'Recording hasn’t started. To try again, choose a tab or window and select Share.')
            :t('Không thể bắt đầu ghi màn hình. Kiểm tra quyền chia sẻ màn hình của trình duyệt hoặc chọn nguồn khác.',
              'Screen recording couldn’t start. Check your browser’s screen sharing permissions or choose a different source.')}
        </p>}
      </div>
      <input type="file" hidden ref={input} accept="video/webm,video/mp4,.mp4,.webm" onChange={e=>file(e.target.files?.[0])}/>
    </div>
    {!upload&&supported&&<label className="lr-manual-review">
      <input type="checkbox" disabled={disabled} checked={capture.review==='manual-demo'}
        onChange={e=>capture.setReview(e.target.checked?'manual-demo':'automatic')}/>
      {t('Bỏ quét trên máy cho lần ghi này (chỉ dữ liệu mẫu)','Skip on-device scan for this recording (synthetic data only)')}
    </label>}
    <p className="lr-privacy" id="lr-share-notice" aria-live="polite">{t('Chỉ dùng dữ liệu giả lập.','Use synthetic data only.')}{' '}
      {upload?t('Bạn chọn khung hình trước khi gửi bản ghi để phân tích.','Choose frames before submitting the recording for analysis.'):
        capture.review==='manual-demo'?t('Mic và chia sẻ trực tiếp sẽ tắt. Hãy kiểm tra các khung hình chưa che trước khi gửi.',
          'Mic and live sharing will stay off. Review the unmasked frames before sending.'):
        !supported?t('Không thể ghi màn hình trên trình duyệt này. Hãy tải video lên.','Screen capture unavailable. Upload a video instead.'):
        voice.screen.available?<><SharingNotice/> {t('Toàn màn hình chỉ ghi trên máy.','Entire screen recordings stay on this device.')}</>:
        t('Trình duyệt này chỉ hỗ trợ ghi trên máy.','This browser supports local recording only.')}</p>
    {recorderWorkspaceEnabled&&destination!=='capture'&&<><div className="lr-exhead"><h2>{t('Thử bằng video mẫu','Try a sample video')}</h2><span>{t('Không cần cấp quyền','No permission needed')}</span></div>
    <div className="lr-examples">
      {examples.map(({id,title,icon:Icon})=><button disabled={disabled} key={id} onClick={()=>{go('record');void capture.sample(id)}}>
        <span className="lr-exicon"><Icon/></span><span><b>{t(title[0],title[1])}</b><small><FileVideo/> {t('Chỉ video','Video only')}</small></span><Play/></button>)}
    </div></>}
  </div>
}

function Monitor({stream,withDom}:{stream:MediaStream;withDom:boolean}) {
  const video=useRef<HTMLVideoElement>(null)
  const {t}=useLanguage()
  const surface=stream.getVideoTracks()[0]?.getSettings().displaySurface
  const label=surface==='monitor'?t('Toàn màn hình','Entire screen'):surface==='window'?t('Cửa sổ','Window'):
    surface==='browser'?t('Tab trình duyệt','Browser tab'):t('Nguồn được chia sẻ','Shared surface')
  useEffect(()=>{
    const el=video.current!
    el.srcObject=stream
    return ()=>{el.srcObject=null}
  },[stream])
  return <div className="lr-monitor" data-surface={surface}>
    <details>
      <summary aria-label={t('Xem trước màn hình đang chia sẻ','Preview shared surface')} aria-describedby="lr-source-info">
        <span className="lr-live-icon"><MonitorPlay aria-hidden="true"/></span>
        <span className="lr-surface" id="lr-source-info">
          <b>{label}</b> · {withDom?t('Video và thao tác DOM','Video and DOM actions'):t('Chỉ quay hình','Video only')}
          <small>{t('Bạn cũng có thể bấm Dừng chia sẻ trên trình duyệt để kết thúc.',
            'You can also use Stop sharing in your browser to finish.')}</small>
        </span>
        <span className="lr-preview-toggle"><Eye aria-hidden="true"/>{t('Xem trước','Preview')}<ChevronDown aria-hidden="true"/></span>
      </summary>
      <video muted autoPlay playsInline ref={video} aria-label={label}/>
    </details>
  </div>
}

function RecordingBar({capture,stopDisabled,discard}:{capture:Capture;stopDisabled:boolean;discard:()=>void}) {
  const {t}=useLanguage()
  const paused=capture.phase==='paused'
  const elapsed=Math.min(capture.elapsed,MAX_MS)
  const discardLabel=t('Bỏ bản ghi','Discard recording')
  return <div className={'lr-dock'+(paused?' paused':'')}>
    <div className="lr-recordbar">
      <div className="lr-elapsed">
        <span role="status"><i/>{paused?t('Tạm dừng','Paused'):capture.stream?t('Đang quay','Recording video'):t('Đang ghi thao tác','Logging steps')}</span>
        <time role="timer">{clock(elapsed)} <small>/ {clock(MAX_MS)}</small></time>
      </div>
      <div className="lr-transport">
        <button type="button" onClick={capture.pause}>
          {paused?<Play/>:<Pause/>}{paused?t('Tiếp tục','Resume'):t('Tạm dừng','Pause')}</button>
        <button type="button" className="lr-stop" disabled={stopDisabled} onClick={capture.stop}>
          <Square/>{t('Dừng ghi','Stop recording')}</button>
        <button type="button" className="lr-icon" aria-label={discardLabel} title={discardLabel} onClick={discard}><Trash2/></button>
      </div>
    </div>
    <div className="lr-ruler" aria-hidden="true">
      <div className="lr-track"><div style={{width:100*elapsed/MAX_MS+'%'}}/></div>
      <div className="lr-timestamps">{[0,1,2,3,4].map(i=><span key={i}>{clock(MAX_MS*i/4)}</span>)}</div>
    </div>
  </div>
}

export function Recording({capture,book,catalog,voice,discard,children}:{capture:Capture;book:Workbook;catalog:Catalog;voice:Dialogue;discard:()=>void;children?:React.ReactNode}) {
  const {t}=useLanguage()
  const {phase,source,stream}=capture
  const paused=phase==='paused'
  const onSheet=source==='sheet'
  const errors:Record<string,string>={
    PRIVACY_SCAN:t('Không thể kiểm tra dữ liệu riêng tư trên máy. Chưa gửi khung hình này.','On-device privacy scan failed. This frame was not shared.'),
    PRIVATE_FRAME:t('Không có vùng chữ đủ rõ để chia sẻ. Hãy thử nguồn khác.','No readable text was safe to share. Try another source.'),
    CAPTURE:t('Quá trình ghi bị gián đoạn. Hãy thử ghi lại.','Recording was interrupted. Try recording again.'),
    LONG:t('Video dài hơn 2 phút. Hãy chọn đoạn ngắn hơn.','This clip exceeds 2 minutes. Choose a shorter one.'),
    SHORT:t('Đoạn ghi quá ngắn. Hãy làm mẫu rồi dừng ghi.','The clip is too short. Show a task before stopping.'),
    FORMAT:t('Chọn video MP4 hoặc WebM dưới 50 MB.','Choose an MP4 or WebM under 50 MB.'),
    SAMPLE:t('Video mẫu chưa sẵn sàng. Hãy tải video lên.','Sample video unavailable. Upload a video instead.'),
  }
  if(phase==='error')return <div className="lr-empty"><h2>{t('Chưa đọc được bản ghi','Could not read this clip')}</h2>
    <p role="alert">{errors[capture.error]??t('Kiểm tra định dạng video hoặc thử ghi lại.','Check the video format or try recording again.')}</p>
    {capture.canRetry&&<>
      <p>{t('Nếu chỉ ghi dữ liệu mẫu, bạn có thể tự kiểm tra các khung hình chưa che trước khi gửi.',
        'For synthetic data only, you can review the unmasked frames before sending.')}</p>
      <button className="lr-primary" onClick={capture.retryManually}>{t('Xem lại không quét','Review without scanning')}</button>
    </>}
    <button onClick={discard}>{t('Quay lại','Go back')}</button></div>
  if(!capture.live)return <div className="lr-empty" role="status"><LoaderCircle className="lr-spin"/>
    <h2>{phase==='choosing'?t('Chọn nguồn trong cửa sổ chia sẻ','Choose what to share'):
      phase==='finishing'?t('Đang kết thúc bản ghi…','Finishing recording…'):
        capture.review==='manual-demo'?t('Đang chọn khung hình để bạn kiểm tra…','Selecting frames for your review…'):
          t('Đang chọn khung hình và che dữ liệu riêng tư…','Selecting frames and masking private data on device…')}</h2>
    {phase==='decoding'&&<progress value={capture.progress} max={1}/>}
    <p>{t('Video vẫn ở trên thiết bị của bạn.','The video is still on your device.')}</p>
    <button onClick={discard}><X/>{t('Hủy','Cancel')}</button></div>
  return <div className="lr-live">
    <RecordingBar capture={capture} stopDisabled={book.busy||(!stream&&!book.program.steps.length)} discard={discard}/>
    {capture.domStatus!=='off'&&<p role="status" className="lr-small lr-dom-status" data-status={capture.domStatus}>
      {capture.domStatus==='available'
        ?t('Với trang ngoài ATOMS, mở tiện ích trên tab đang chia sẻ rồi bấm Kết nối tab này.',
          'For sites outside ATOMS, open the extension on the shared tab and choose Connect this tab.')
        :capture.domStatus==='lost'?t('Đã ngắt ghi DOM. Video vẫn tiếp tục ghi.','DOM capture disconnected. Video continues recording.')
        :capture.domStatus==='limit'?t('Đã ghi tối đa 80 thao tác DOM.','The DOM capture reached its 80-action limit.')
        :t('Thao tác DOM đã ghi: ','DOM actions recorded: ')+capture.dom.length}
    </p>}
    {capture.review==='manual-demo'?<p role="status" className="lr-small">
      {t('Đang ghi trên máy. Đã tắt quét, mic và chia sẻ trực tiếp cho lần này.',
        'Recording locally. Scan, mic and live sharing are off for this recording.')}
    </p>:<VoiceControl voice={voice} paused={paused} onSheet={onSheet}/>}
    <VoiceIssue voice={voice}/>
    {children}
    {onSheet?<><h1>{t('Thực hiện công việc trên bảng','Demonstrate a sheet task')}</h1>
      <p>{t('Chọn bảng, áp dụng từng thao tác rồi dừng ghi. Chỉ những bước đã áp dụng mới được lưu.',
        'Choose a table, apply steps, then stop. Only applied steps are logged.')}</p>
      <WorkbookView catalog={catalog} book={book} disabled={paused}/></>:stream&&<Monitor stream={stream}
        withDom={capture.domStatus==='values'||capture.domStatus==='connected'||capture.dom.length>0}/>}
  </div>
}

export function Evidence({capture,actions,note,send,discard,busy,voice,children}:{capture:Capture;voice:Dialogue;actions?:Program;note:string;send:(value:Proof)=>void;discard:()=>void;busy:boolean;children?:React.ReactNode}) {
  const {t}=useLanguage()
  const {url,frames,omitted,included}=capture
  const [log,include]=useState(!!actions?.steps.length)
  const [consent,allow]=useState(false)
  const [includeDom,setIncludeDom]=useState(true)
  const [attach,setAttach]=useState(false)
  const {proposal,sent,visionError}=voice.screen
  const checked=proposal?.complete&&proposal.seq===sent&&!visionError&&included.length>0&&!actions
    ?proposal.draft:undefined
  const liveDraft=attach&&checked?checked:undefined
  useEffect(()=>allow(false),[note])
  const [focus,current]=useState<number>()
  const [zoom,magnify]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const video=useRef<HTMLVideoElement>(null)
  const index=frames.findIndex(frame=>frame.ms===focus)
  const selected=frames[index]
  const hasLog=log&&!!actions?.steps.length
  const dom=includeDom&&included.length?capture.dom:[]
  const domLabels={click:t('Bấm','Click'),fill:t('Điền','Fill'),check:t('Đánh dấu','Check'),select:t('Chọn','Select')}
  const differences=compareNoteNumbers(note,hasLog?actions:liveDraft)
  const ready=consent && !busy && !capture.scanning && (!!included.length||hasLog)
  function view(ms:number) {
    current(ms)
    if(video.current) {video.current.pause();video.current.currentTime=ms/1000}
    if(!dialog.current?.open){magnify(false);dialog.current?.showModal()}
  }
  function toggle(ms:number) {
    if(busy||capture.scanning)return
    capture.toggle(ms)
    allow(false)
  }
  return <div className="lr-evidence">
    <div className="lr-bar"><h1>{t('Xem lại bản ghi','Review recording')}</h1>
      <button className="lr-subtle" disabled={busy} onClick={discard}><Trash2/>{t('Bỏ bản ghi','Discard recording')}</button>
    </div>
    <SharedReminder voice={voice}/>
    {url && <>
      <video ref={video} controls playsInline muted src={url} onPlay={()=>current(undefined)}/>
      <div className="lr-bar lr-evidence-bar">
        <span>{clock(capture.elapsed)} · {included.length}/{frames.length} {t('khung được chọn','frames selected')}</span>
        <button className="lr-subtle" disabled={busy||capture.scanning||included.length>=MAX_FRAMES||frames.length>=30}
          onClick={()=>{if(video.current){capture.addFrame(video.current);allow(false)}}}><ImagePlus/>{t('Thêm khung hiện tại','Add current frame')}</button>
        <a download={'demo.'+capture.extension} href={url}><Download/>{t('Lưu video','Save video')}</a>
      </div>
      {capture.scanning&&capture.review==='automatic'&&<p role="status">{t('Đang che dữ liệu riêng tư…','Masking private data…')}</p>}
      {capture.error&&<p role="alert">{t('Chưa thêm khung hình. Hãy chọn khung rõ chữ hơn.','Frame skipped. Select one with clearer text.')}</p>}
      <div className="lr-film" aria-label={t('Chọn hình gửi đi','Select frames to share')}>
        {frames.map(f=><div key={f.ms} className={(omitted.includes(f.ms)?'off ':'')+(focus===f.ms?'focused':'')}>
          <button className="lr-thumb" onClick={()=>view(f.ms)} aria-label={t('Xem lúc ','View at ')+stamp(f.ms)}>
            <img alt="" src={'data:image/jpeg;base64,'+f.jpeg}/><time>{stamp(f.ms)}</time>
          </button>
          <button disabled={busy||capture.scanning||(omitted.includes(f.ms)&&included.length>=MAX_FRAMES)} className="lr-pickframe"
            aria-label={t('Chọn khung ','Select frame ')+stamp(f.ms)} aria-pressed={!omitted.includes(f.ms)}
            onClick={()=>toggle(f.ms)}>{omitted.includes(f.ms)?<Plus/>:<Check/>}</button>
        </div>)}
      </div>
      <dialog ref={dialog} className="lr-inspect" aria-label={t('Xem ảnh trước khi gửi','Inspect frame before sending')}
        onKeyDown={e=>{
          if(e.key==='ArrowLeft'&&index>0)view(frames[index-1].ms)
          if(e.key==='ArrowRight'&&index<frames.length-1)view(frames[index+1].ms)
        }}>
        <header className="lr-bar">
          <button className="lr-icon" aria-label={t('Khung trước','Previous frame')} disabled={index<=0}
            onClick={()=>view(frames[index-1].ms)}><ChevronLeft/></button>
          <b>{index+1}/{frames.length}</b>
          <button className="lr-icon" aria-label={t('Khung sau','Next frame')} disabled={index<0||index===frames.length-1}
            onClick={()=>view(frames[index+1].ms)}><ChevronRight/></button>
          {selected&&<time>{stamp(selected.ms)}</time>}
          <button className="lr-icon" aria-label={zoom?t('Vừa khung','Fit'):t('Phóng to','Zoom in')}
            onClick={()=>magnify(!zoom)}>{zoom?<ZoomOut/>:<ZoomIn/>}</button>
          <button className="lr-icon" aria-label={t('Đóng ảnh','Close frame')} onClick={()=>dialog.current?.close()}><X/></button>
        </header>
        {selected&&<>
          <div className={zoom?'lr-original':''} tabIndex={0}>
            <img alt={t('Khung hình lúc ','Frame at ')+stamp(selected.ms)} src={'data:image/jpeg;base64,'+selected.jpeg}/>
          </div>
          <footer className="lr-bar">
            <label><input type="checkbox" checked={!omitted.includes(selected.ms)}
              disabled={busy||capture.scanning||(omitted.includes(selected.ms)&&included.length>=MAX_FRAMES)} onChange={()=>toggle(selected.ms)}/>
              {t('Gửi khung này','Include this frame')}</label>
            <button onClick={()=>dialog.current?.close()}>{t('Quay lại video','Back to video')}</button>
          </footer>
        </>}
      </dialog>
      <p className="lr-small" role="status">{capture.review==='manual-demo'?
        t('Khung hình chưa được che. Bỏ chọn mọi khung chứa dữ liệu thật trước khi gửi. Tối đa 12 khung hình.',
          'These frames are unmasked. Deselect any frames containing real data before sending. Limit of 12 frames.'):
        t('Khung hình được che tự động trên máy. Hãy xem kỹ và bỏ chọn khung còn thông tin riêng. Tối đa 12 khung hình.',
        'Frames are masked on device. Check each one and untick any that still show private details. Limit of 12 frames.')}</p>
    </>}
    {!!actions?.steps.length&&<div className="lr-trace">
      <label><input type="checkbox" checked={log} disabled={busy} onChange={e=>{include(e.target.checked);allow(false)}}/>
        {t('Gửi kèm thao tác','Include action log')} · {nameOf(t,actions.source)}</label>
      <ol>{actions.steps.map((step,i)=><li key={i}>{nameOf(t,step.skill)} · {describe(step,t)}</li>)}</ol>
    </div>}
    {capture.dom.length>0&&<div className="lr-trace">
      <label><input type="checkbox" checked={includeDom} disabled={busy||!included.length}
        onChange={e=>{setIncludeDom(e.target.checked);allow(false)}}/>
        {t('Gửi kèm thao tác DOM','Include DOM actions')}</label>
      <details>
        <summary>{capture.dom.length} {t('thao tác đã ghi từ tab chia sẻ','actions recorded from the shared tab')}</summary>
        <ol>{capture.dom.map(event=><li key={event.seq}><time>{stamp(event.ms)}</time> · {domLabels[event.kind]}
          {event.detail? ' · '+event.detail.value:''}</li>)}</ol>
      </details>
    </div>}
    {proposal?.draft&&<div className="lr-trace">
      <ProgressSteps voice={voice}/>
      {checked&&<label><input type="checkbox" checked={attach} disabled={busy}
        onChange={e=>{setAttach(e.target.checked);allow(false)}}/>
        {t('Gửi kèm nháp để đối chiếu với ảnh đã chọn','Include draft for comparison with selected frames')}</label>}
    </div>}
    {children}
    {differences&&<div className="lr-voice-warning" role="status">
      <b>{t('Kiểm tra lại số trước khi gửi','Check the numbers before sending')}</b>
      <p>{t('Thao tác dùng ','Applied steps use ')}<strong>{differences.steps}</strong>
        {t('. Ghi chú còn có ','. Your note also mentions ')}<strong>{differences.note}</strong>.
        {' '}{t('Nếu PA nghe nhầm, hãy sửa ghi chú.','Correct the note if a number was misheard.')}</p>
      <button type="button" className="lr-subtle" onClick={()=>document.getElementById('lr-message')?.focus()}>
        {t('Sửa ghi chú','Edit note')}</button>
    </div>}
    <div className="lr-consent">
      <label><input type="checkbox" checked={consent} disabled={busy||capture.scanning} onChange={e=>allow(e.target.checked)}/>
        <span>{capture.review==='manual-demo'?t('Tôi đã kiểm tra các khung hình chưa che. Chỉ có dữ liệu mẫu. Tôi đồng ý gửi cho nhà cung cấp AI.',
          'I reviewed the unmasked frames. Only synthetic data is included. I agree to share it with the AI provider.'):
          t('Đây là dữ liệu giả lập. Cho phép gửi cho nhà cung cấp AI.',
          'This is synthetic data. Allow sharing with the configured AI provider.')}
        <small>{[url?included.length+t(' khung hình',' frames'):'',
          liveDraft?t('Kèm nháp','Includes draft'):'',
          hasLog?actions!.steps.length+t(' thao tác',' steps'):'',
          dom.length?dom.length+t(' thao tác DOM',' DOM actions'):'',
          note.trim()?t('Kèm ghi chú','Includes note'):''].filter(Boolean).join(' · ')}</small></span></label>
      <button className="lr-primary" disabled={!ready}
        onClick={()=>send({...(included.length?{frames:included}:{}),...(hasLog?{actions}:{}),
          ...(dom.length?{dom}:{}),...(liveDraft?{live_draft:liveDraft}:{})})}>
        {busy&&<LoaderCircle className="lr-spin"/>}
        {busy?t('PA đang phân tích…','Analyzing…'):t('Phân tích bản ghi','Analyze recording')}<ArrowRight/></button>
    </div>
  </div>
}
