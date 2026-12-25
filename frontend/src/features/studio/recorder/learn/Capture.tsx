import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, CloudUpload, Download, FileSpreadsheet, FileVideo, ImagePlus, LoaderCircle, MonitorPlay, MousePointer2, Pause, Play, Plus, ScanLine, Square, Trash2, Video, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useLanguage } from '../../language'
import { recorderWorkspaceEnabled } from '../../deployment'
import { clock, compareNoteNumbers, describe, nameOf, stamp, type Catalog, type Program, type Proof } from './contracts'
import { canShare, MAX_FRAMES } from './media'
import type { Capture } from './useCapture'
import { WorkbookView } from './WorkbookView'
import type { Workbook } from './workbook'
import type { Dialogue } from './useDialogue'
import { VoiceControl, VoiceIssue } from './DialogueView'
import { ProgressSteps, ScreenStatus, SharedReminder, SharingNotice } from './ScreenView'

const examples = [
  {id:'one',title:['Sự cố chậm phản hồi','Late incident responses'],icon:MonitorPlay},
  {id:'two',title:['Chênh lệch theo lô','Batch differences'],icon:FileSpreadsheet},
  {id:'three',title:['Tổng theo nhà cung cấp','Totals by supplier'],icon:ScanLine},
] as const

export function Home({capture,book,voice,open,disabled,picker,choose}:{capture:Capture;book:Workbook;voice:Dialogue;
  open:()=>void;disabled:boolean;picker:boolean;choose:(open:boolean)=>void}) {
  const {t}=useLanguage()
  const destination=recorderWorkspaceEnabled?new URLSearchParams(location.search).get('tool'):null
  const upload=destination==='video'
  const focused=upload||destination==='capture'
  const assisted=canShare()&&voice.screen.available
  const [video,record]=useState(false)
  const [drag,hover]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{if(picker)heading.current?.focus()},[picker])
  function file(value?:File) {
    if(!value||disabled)return
    open()
    capture.upload(value)
  }
  function start(kind:'tab'|'sheet') {
    book.reset()
    open()
    voice.screen.combine(kind==='tab'&&assisted)
    void capture.start(kind,kind==='tab'||video)
  }
  return <div className="lr-home">
    <p className="lr-kicker"><MousePointer2/> Skill Recorder</p>
    <h1>{upload?t('Dùng video có sẵn','Use a video'):picker&&focused?t('Ghi màn hình','Record screen'):
      t('Làm mẫu cho trợ lý','Teach your assistant')}</h1>
    <p>{t('Thực hiện công việc một lần. Mình sẽ đọc thao tác, hỏi lại chỗ chưa rõ và dựng quy trình để bạn chạy lại.',
      'Show me a task once. I’ll check the steps with you and build a workflow you can run again.')}</p>
    {!picker&&!focused&&recorderWorkspaceEnabled&&<a className="lr-workspace-link" href={'/?view=workspace&lang='+t('vi','en')}>
      <MonitorPlay/><span><b>{t('Xem PA làm việc trong Workspace','Watch PA in Workspace')}</b>
        <small>{t('Xem người dùng làm mẫu, rồi xem ATOMS tự đối soát một hóa đơn mới.',
          'Watch a user demonstrate the task, then see ATOMS reconcile a different invoice.')}</small></span><ChevronRight/></a>}
    {!picker&&!focused&&recorderWorkspaceEnabled&&<a className="lr-workspace-free" href={'/?view=workspace&mode=free&lang='+t('vi','en')}>
      {t('Tự dùng Messages, Database và Sheets · Tắt PA','Open Messages, Database and Sheets without PA')} →</a>}
    <div className={'lr-drop'+(drag?' lr-hover':'')} onDragOver={e=>{e.preventDefault();hover(true)}}
      onDragLeave={()=>hover(false)} onDrop={e=>{e.preventDefault();hover(false);file(e.dataTransfer.files[0])}}>
      {!picker?<div className="lr-dropmain">
        <div className="lr-art" aria-hidden="true">
          <div className="lr-sheetart"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
          <div className="lr-cursor"><MousePointer2/></div>
          <div className="lr-rec-badge"><span/>REC</div>
        </div>
        <div className="lr-actions">
          {!upload&&<button disabled={disabled} className="lr-primary lr-start" onClick={()=>choose(true)}><Video/>{t('Bắt đầu ghi','Start recording')}</button>}
          <button className={upload?'lr-primary':undefined} disabled={disabled} onClick={()=>input.current?.click()}><CloudUpload/>{t('Tải video lên','Upload video')}</button>
        </div>
        <span>{t('Hoặc thả video vào đây · MP4, WebM · tối đa 2 phút, 50 MB',
          'Or drop a video here · MP4, WebM · up to 2 minutes, 50 MB')}</span>
      </div>:<div className="lr-pick">
        <div className="lr-bar"><h2 tabIndex={-1} ref={heading}>{t('Bạn muốn ghi ở đâu?','Where will you demonstrate?')}</h2>
          <button aria-label={t('Đóng','Close')} className="lr-icon" onClick={()=>choose(false)}><X/></button></div>
        {capture.startFailed&&<p className="lr-share-hint" role="status">
          {capture.error==='PERMISSION'
            ?t('Chưa bắt đầu ghi. Để thử lại, chọn một tab hoặc cửa sổ rồi bấm Chia sẻ.',
              'Recording hasn’t started. To try again, choose a tab or window and select Share.')
            :t('Không thể bắt đầu ghi màn hình. Kiểm tra quyền chia sẻ màn hình của trình duyệt hoặc chọn nguồn khác.',
              'Screen recording couldn’t start. Check your browser’s screen sharing permissions or choose a different source.')}
        </p>}
        <button disabled={disabled||!canShare()} aria-describedby={assisted?'lr-share-notice':undefined}
          onClick={()=>start('tab')}><MonitorPlay/><div>
          <b>{t('Quay một tab, cửa sổ hoặc toàn màn hình','Record a tab, window or entire screen')}</b>
          <span>{assisted?t('Chọn tab hoặc cửa sổ để trợ lý theo dõi, hỏi bằng giọng nói và dựng nháp. Toàn màn hình chỉ ghi trên máy.',
            'Share a tab or window for voice guidance and a live draft. Entire screen recordings stay on this device.'):
            canShare()?t('Trình duyệt này chỉ hỗ trợ ghi trên máy.','This browser supports local recording only.'):
            t('Trình duyệt chưa hỗ trợ. Hãy tải video hoặc dùng bảng mẫu.',
            'Screen capture unavailable. Upload a video or use the sheet.')}</span></div><ChevronRight/></button>
        {assisted&&<p id="lr-share-notice" className="lr-privacy"><SharingNotice/></p>}
        <button disabled={disabled} onClick={()=>start('sheet')}><FileSpreadsheet/><div>
          <b>{t('Làm trên bảng mẫu','Use the practice sheet')}</b>
          <span>{t('Ghi từng thao tác đã áp dụng trong ATOMS. Mình sẽ hỏi khi cần làm rõ.',
            'Record applied sheet steps in ATOMS. I’ll ask about unclear choices.')}</span></div><ChevronRight/></button>
        {canShare()&&<label><input type="checkbox" checked={video} onChange={e=>record(e.target.checked)}/>
          {t('Quay thêm video khi dùng bảng mẫu','Also capture video when using the practice sheet')}</label>}
      </div>}
      <input type="file" hidden ref={input} accept="video/webm,video/mp4,.mp4,.webm" onChange={e=>file(e.target.files?.[0])}/>
    </div>
    <p className="lr-privacy">{picker&&assisted?t('Chỉ dùng dữ liệu giả lập. Bạn có thể tắt chia sẻ và mic bất cứ lúc nào.',
      'Use synthetic data only. You can stop sharing and turn off the mic at any time.'):
      t('Chỉ dùng dữ liệu giả lập. Bạn chọn khung hình trước khi gửi bản ghi để phân tích.',
      'Use synthetic data only. Choose frames before submitting the recording for analysis.')}</p>
    {recorderWorkspaceEnabled&&!(picker&&focused)&&<><div className="lr-exhead"><h2>{t('Thử bằng video mẫu','Try a sample video')}</h2><span>{t('Không cần cấp quyền','No permission needed')}</span></div>
    <div className="lr-examples">
      {examples.map(({id,title,icon:Icon})=><button disabled={disabled} key={id} onClick={()=>{open();void capture.sample(id)}}>
        <span className="lr-exicon"><Icon/></span><span><b>{t(title[0],title[1])}</b><small><FileVideo/> {t('Chỉ video','Video only')}</small></span><Play/></button>)}
    </div></>}
  </div>
}

function Monitor({stream}:{stream:MediaStream}) {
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
    <div className="lr-surface"><MonitorPlay/><b>{label}</b> · {t('Chỉ quay hình','Video only')}</div>
    <p>{t('Làm mẫu trên nguồn đã chọn. Dùng nút Dừng chia sẻ của trình duyệt hoặc quay lại đây bấm Dừng ghi.',
      'Work on the shared surface. Use the browser’s Stop sharing control or return here and select Stop recording.')}</p>
    <details><summary>{t('Xem trước màn hình đang chia sẻ','Preview shared surface')}</summary>
      <video muted autoPlay playsInline ref={video}/></details>
  </div>
}

export function Recording({capture,book,catalog,voice,discard,children}:{capture:Capture;book:Workbook;catalog:Catalog;voice:Dialogue;discard:()=>void;children?:React.ReactNode}) {
  const {t}=useLanguage()
  const {phase,source,stream}=capture
  const paused=phase==='paused'
  const onSheet=source==='sheet'
  const errors:Record<string,string>={
    CAPTURE:t('Quá trình ghi bị gián đoạn. Hãy thử ghi lại.','Recording was interrupted. Try recording again.'),
    LONG:t('Video dài hơn 2 phút. Hãy chọn đoạn ngắn hơn.','This clip exceeds 2 minutes. Choose a shorter one.'),
    SHORT:t('Đoạn ghi quá ngắn. Hãy làm mẫu rồi dừng ghi.','The clip is too short. Show a task before stopping.'),
    FORMAT:t('Chọn video MP4 hoặc WebM dưới 50 MB.','Choose an MP4 or WebM under 50 MB.'),
    SAMPLE:t('Video mẫu chưa sẵn sàng. Bạn vẫn có thể mở bảng thực hành.','Sample video unavailable. Try the practice sheet.'),
  }
  if(phase==='error')return <div className="lr-empty"><h2>{t('Chưa đọc được bản ghi','Could not read this clip')}</h2>
    <p role="alert">{errors[capture.error]??t('Kiểm tra định dạng video hoặc thử ghi lại.','Check the video format or try recording again.')}</p>
    <button onClick={discard}>{t('Quay lại','Go back')}</button></div>
  if(!capture.live)return <div className="lr-empty" role="status"><LoaderCircle className="lr-spin"/>
    <h2>{phase==='choosing'?t('Chọn nguồn trong cửa sổ chia sẻ','Choose what to share'):
      phase==='finishing'?t('Đang kết thúc bản ghi…','Finishing recording…'):t('Đang chọn khung hình trên thiết bị…','Selecting frames on device…')}</h2>
    {phase==='decoding'&&<progress value={capture.progress} max={1}/>}
    <p>{t('Video vẫn ở trên thiết bị của bạn.','The video is still on your device.')}</p>
    <button onClick={discard}><X/>{t('Hủy','Cancel')}</button></div>
  return <div>
    <div className="lr-dock">
    <div className={'lr-recordbar'+(paused?' paused':'')}>
      <span><i/>{paused?t('Tạm dừng','Paused'):stream?t('Đang quay','Recording video'):t('Đang ghi thao tác','Logging steps')}</span>
      <time>{clock(capture.elapsed)} / 02:00</time>
      <button onClick={capture.pause}>{paused?<Play/>:<Pause/>}{paused?t('Tiếp tục','Resume'):t('Tạm dừng','Pause')}</button>
      <button className="lr-stop" disabled={book.busy||(!stream&&!book.program.steps.length)} onClick={capture.stop}>
        <Square/>{t('Dừng ghi','Stop recording')}</button>
      <button className="lr-icon" aria-label={t('Bỏ bản ghi','Discard recording')} onClick={discard}><Trash2/></button>
    </div>
    <VoiceControl voice={voice} paused={paused} onSheet={onSheet}/>
    </div>
    <VoiceIssue voice={voice}/>
    {!onSheet&&!paused&&voice.screen.hybrid&&<ScreenStatus voice={voice}/>}
    {children}
    {onSheet?<><h1>{t('Thực hiện công việc trên bảng','Demonstrate a sheet task')}</h1>
      <p>{t('Chọn bảng, áp dụng từng thao tác rồi dừng ghi. Chỉ những bước đã áp dụng mới được lưu.',
        'Choose a table, apply steps, then stop. Only applied steps are logged.')}</p>
      <WorkbookView catalog={catalog} book={book} disabled={paused}/></>:stream&&<Monitor stream={stream}/>}
  </div>
}

export function Evidence({capture,actions,note,send,discard,busy,voice,children}:{capture:Capture;voice:Dialogue;actions?:Program;note:string;send:(value:Proof)=>void;discard:()=>void;busy:boolean;children?:React.ReactNode}) {
  const {t}=useLanguage()
  const {url,frames,omitted,included}=capture
  const [log,include]=useState(!!actions?.steps.length)
  const [consent,allow]=useState(false)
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
  const differences=compareNoteNumbers(note,hasLog?actions:liveDraft)
  const ready=consent && !busy && (!!included.length||hasLog)
  function view(ms:number) {
    current(ms)
    if(video.current) {video.current.pause();video.current.currentTime=ms/1000}
    if(!dialog.current?.open){magnify(false);dialog.current?.showModal()}
  }
  function toggle(ms:number) {
    if(busy)return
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
        <button className="lr-subtle" disabled={busy||included.length>=MAX_FRAMES||frames.length>=30}
          onClick={()=>{if(video.current){capture.addFrame(video.current);allow(false)}}}><ImagePlus/>{t('Thêm khung hiện tại','Add current frame')}</button>
        <a download={'demo.'+capture.extension} href={url}><Download/>{t('Lưu video','Save video')}</a>
      </div>
      <div className="lr-film" aria-label={t('Chọn hình gửi đi','Select frames to share')}>
        {frames.map(f=><div key={f.ms} className={(omitted.includes(f.ms)?'off ':'')+(focus===f.ms?'focused':'')}>
          <button className="lr-thumb" onClick={()=>view(f.ms)} aria-label={t('Xem lúc ','View at ')+stamp(f.ms)}>
            <img alt="" src={'data:image/jpeg;base64,'+f.jpeg}/><time>{stamp(f.ms)}</time>
          </button>
          <button disabled={busy||(omitted.includes(f.ms)&&included.length>=MAX_FRAMES)} className="lr-pickframe"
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
              disabled={busy||(omitted.includes(selected.ms)&&included.length>=MAX_FRAMES)} onChange={()=>toggle(selected.ms)}/>
              {t('Gửi khung này','Include this frame')}</label>
            <button onClick={()=>dialog.current?.close()}>{t('Quay lại video','Back to video')}</button>
          </footer>
        </>}
      </dialog>
      <p className="lr-small">{t('Bấm vào ảnh để xem lớn. Bỏ chọn khung có thông tin riêng. Tối đa 12 khung hình.',
        'Click to enlarge a frame. Untick any sensitive frames. Limit of 12 frames.')}</p>
    </>}
    {!!actions?.steps.length&&<div className="lr-trace">
      <label><input type="checkbox" checked={log} disabled={busy} onChange={e=>{include(e.target.checked);allow(false)}}/>
        {t('Gửi kèm thao tác','Include action log')} · {nameOf(t,actions.source)}</label>
      <ol>{actions.steps.map((step,i)=><li key={i}>{nameOf(t,step.skill)} · {describe(step,t)}</li>)}</ol>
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
      <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>allow(e.target.checked)}/>
        <span>{t('Đây là dữ liệu giả lập. Cho phép gửi cho OpenAI.',
          'This is synthetic data. Allow sharing with OpenAI.')}
        <small>{[url?included.length+t(' khung hình',' frames'):'',
          liveDraft?t('Kèm nháp','Includes draft'):'',
          hasLog?actions!.steps.length+t(' thao tác',' steps'):'',
          note.trim()?t('Kèm ghi chú','Includes note'):''].filter(Boolean).join(' · ')}</small></span></label>
      <button className="lr-primary" disabled={!ready}
        onClick={()=>send({...(included.length?{frames:included}:{}),...(hasLog?{actions}:{}),...(liveDraft?{live_draft:liveDraft}:{})})}>
        {busy&&<LoaderCircle className="lr-spin"/>}
        {busy?t('PA đang phân tích…','Analyzing…'):t('Phân tích bản ghi','Analyze recording')}<ArrowRight/></button>
    </div>
  </div>
}
