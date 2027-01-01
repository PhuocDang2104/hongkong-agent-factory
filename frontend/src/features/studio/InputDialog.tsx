import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, FileUp, LoaderCircle, Table2, X } from 'lucide-react'
import type { Desk } from './operations'
import { canApprove, type CellDecision, type ReportRule, type ReportTable } from './inputReport'
import { CellReview } from './CellReview'
import { account } from './shared'
import { useLanguage } from './language'
import { readSource, UncertainScan } from './readSource'
import { accepted, DocumentTools, DownloadConversion, readDocument, readerProblem, type Artifact, type Reader } from './documentTools'
import './input-dialog.css'

type Props={desk:Desk;kinds:string[];rules?:ReportRule[];close:()=>void;finish:(table:ReportTable)=>Promise<void>}
export function InputDialog({desk,kinds,rules,close,finish}:Props) {
  const {t,vi}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const active=useRef<AbortController|undefined>(undefined)
  const [text,setText]=useState('')
  const [uncertain,setUncertain]=useState('')
  const [error,setError]=useState('')
  const [draft,setDraft]=useState<ReportTable|null>(null)
  const [loading,setLoading]=useState(true)
  const [expired,setExpired]=useState(false)
  const [progress,setProgress]=useState('')
  const [file,setFile]=useState('')
  const [kind,setKind]=useState(kinds[0])
  const [reader,choose]=useState<Reader>('default')
  const [artifact,setArtifact]=useState<Artifact>()
  const [clipped,markClipped]=useState(false)
  const image=kind==='imageInput'
  const documentFile=kind==='documentInput'
  const remote=reader!=='default'
  const accept=remote||documentFile?accepted(reader,kind):image?'image/png,image/jpeg':'.txt,.csv'
  const [ready,review]=useState(false)
  const fields=desk.session.versions[desk.version-1].spec.fields
  const busy=!!progress||loading||expired
  const limit=text.length>6000
  const needsCorrection=!!uncertain && uncertain.replace(/\s/g,'')===text.replace(/\s/g,'')
  const blocked=busy||!text.trim()||limit||needsCorrection
  useEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    const controller=active.current=new AbortController()
    void account?.pendingReport(desk.id,controller.signal).then(table=>{
      if(!controller.signal.aborted)setDraft(table)
    }).catch(e=>{
      if(controller.signal.aborted)return
      setExpired(true)
      setError(e.code===401?t('Phiên đã hết hạn. Đăng nhập lại.','Your session expired. Sign in again.'):
        t('Không tải được bản kiểm tra. Đóng và mở lại.','Could not load the review. Close and reopen it.'))
    }).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>{active.current?.abort();modal.close()}
  },[desk.id])
  function change(value:string){
    setText(value)
    setError('')
    review(false)
  }
  function reset(){
    setFile('')
    setUncertain('')
    setArtifact(undefined)
    markClipped(false)
    change('')
  }
  async function load(file?:File){
    if(!file||busy)return
    const controller=active.current=new AbortController()
    setProgress(image?t('Đang đọc ảnh…','Reading image…'):t('Đang đọc…','Reading…'))
    try{
      if(remote||documentFile){
        const extension=file.name.toLowerCase().match(/\.[a-z]+$/)?.[0]??''
        if(!accept.split(',').includes(extension))throw Error('document-format')
        const result=await readDocument(file,remote?file.name:'sample'+extension,controller.signal,reader,t)
        if(controller.signal.aborted)return
        reset()
        setFile(file.name)
        change(result.text)
        setArtifact(result.artifact)
        markClipped(result.clipped)
        return
      }
      reset()
      const value=await readSource(file,image,controller.signal,n=>setProgress('OCR · '+n+'%'))
      if(controller.signal.aborted)return
      setFile(file.name)
      change(value)
    }catch(e){
      if(controller.signal.aborted)return
      if(remote||documentFile){
        const reason=(e as Error).message
        if(reason!=='cancel'){reset();setError(readerProblem(reason,t))}
        return
      }
      if(e instanceof UncertainScan){
        setFile(file.name)
        setUncertain(e.text)
        change(e.text)
        return
      }
      setError(image?t('Không đọc được ảnh. Dùng PNG hoặc JPEG rõ chữ, tối đa 5 MB và 16 MP.','Could not read the image. Use a clear PNG or JPEG up to 5 MB and 16 MP.'):
        t('Mở tệp TXT hoặc CSV mã hóa UTF-8, tối đa 24 KB.','Open a UTF-8 TXT or CSV up to 24 KB.'))
    } finally {setProgress('')}
  }
  async function submit(){
    if(!account||blocked||!ready)return
    const controller=active.current=new AbortController()
    setProgress(t('Đang lập báo cáo…','Preparing report…'))
    setError('')
    try{
      const table=await account.report(desk.id,desk.version,vi?'vi':'en',text,controller.signal,rules,image||remote?'ocr':'text')
      if(controller.signal.aborted)return
      if(!canApprove(table)){
        if(table.review?.field_review_v2)setDraft(table)
        else setError(t('Chưa có bằng chứng từ nguồn. Hãy chạy lại.','Missing source evidence. Run the report again.'))
        return
      }
      await finish(table)
    }catch(e){
      const code=(e as {code?:number}).code
      if(code===401)setExpired(true)
      setError(code===401?t('Phiên đã hết hạn. Đăng nhập lại.','Your session expired. Sign in again.'):
        code===422?t('Chưa xác minh được từng dòng. Kiểm tra nội dung và các cột, chia nhỏ danh sách trên 20 dòng rồi thử lại.','Could not verify every row. Check the source and columns, split lists over 20 records, then retry.'):
        code===409?t('Phiên bản đã thay đổi. Mở lại Canvas.','Version changed. Reopen Canvas.'):
          t('Chưa tạo được báo cáo. Văn bản vẫn ở đây để bạn thử lại.','Report unavailable. Your text is here for another try.'))
    } finally {setProgress('')}
  }
  async function decide(change?:CellDecision|CellDecision[]){
    const decisions=Array.isArray(change)?change:change?[change]:[]
    if(!account||!draft?.review||busy||(change&&!decisions.length))return
    const cell=decisions[0]
    const controller=active.current=new AbortController()
    setError('')
    setProgress(cell?.action==='recheck'?t('Đang kiểm tra ô…','Rechecking cell…'):t('Đang lưu…','Saving…'))
    try{
      const result=await account.reportReview({desk:desk.id,reportRef:draft.review.reportRef,
        baseRevision:draft.review.revision,decisions,decline:!cell},controller.signal)
      if(controller.signal.aborted)return
      setDraft(result)
      if(!cell){
        review(false)
        if(!text)close()
      }else if(cell.action==='recheck'&&!result?.review?.findings.some(f=>
          f.recordId===cell.recordId&&f.column===cell.column&&f.suggestion)){
        setError(t('Chưa tìm thấy giá trị có căn cứ. Hãy kiểm tra trích đoạn.',
          'No supported value found. Check the excerpt.'))
      }
    }catch(e){
      if(controller.signal.aborted)return
      const code=(e as {code?:number}).code
      if(code===401||code===409)setExpired(true)
      setError(code===401?t('Phiên đã hết hạn. Đăng nhập lại.','Your session expired. Sign in again.'):
        code===409?t('Báo cáo đã thay đổi. Đóng và mở lại để kiểm tra bản mới.',
          'The report changed. Close and reopen it to review the latest version.'):
        code===422?t('Hãy dùng đúng giá trị trong trích đoạn và kiểm tra định dạng.',
          'Use an exact value from this excerpt and check the format.'):
          t('Không lưu được quyết định. Hãy thử lại.','Could not save your decision. Try again.'))
    }finally{setProgress('')}
  }
  return createPortal(<dialog ref={dialog} aria-labelledby="report-heading" className="report-input" onCancel={close}>
    <div className="report-heading"><span><Table2 size={21}/></span><div><small>{draft?t('KIỂM TRA','REVIEW'):t('ĐẦU VÀO','RUN INPUT')}</small><h2 id="report-heading">{desk.title}</h2></div>
      <button onClick={close} aria-label={t('Đóng','Close')}><X size={19}/></button></div>
    {draft?.review?<CellReview table={draft} progress={progress} disabled={busy} error={error}
      decide={decide} finish={finish}/>:<>
    <div className="report-body">
      <div className="report-columns">{fields.map(f=><span key={f.name}>
        {f.name}{f.required&&t(' (bắt buộc)',' (required)')}
      </span>)}</div>
      {kinds.length>1&&<div className="report-switch" role="group" aria-label={t('Nguồn dữ liệu','Input type')}>{kinds.map(source=><button key={source} disabled={busy} aria-pressed={kind===source}
        onClick={()=>{if(kind!==source){setKind(source);choose('default');reset()}}}>
          {source==='imageInput'?t('Ảnh','Image'):source==='documentInput'?'PDF / Office':t('Văn bản / CSV','Text / CSV')}</button>)}</div>}
      {(image||documentFile)&&<DocumentTools reader={reader} kind={kind} disabled={busy} change={value=>{choose(value);reset()}}/>}
      <label className="report-drop" onDrop={e=>{e.preventDefault();void load(e.dataTransfer.files[0])}} onDragOver={e=>e.preventDefault()}>
        <FileUp size={24}/>
        <strong>{file||(image?t('Mở hoặc thả ảnh','Choose or drop an image'):t('Mở hoặc thả tệp','Choose or drop a file'))}</strong>
        <small>{remote||documentFile?accept+' · 3 MB':image?'PNG, JPEG · 5 MB':'TXT, CSV · UTF-8'}</small>
        <input type="file" accept={accept} disabled={busy}
          onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
      </label>
      {artifact&&<DownloadConversion artifact={artifact}/>}
      {clipped&&<div className="invalid" role="alert">{t('Chỉ đọc được một phần tệp. Đối chiếu với bản gốc.',
        'Only part of this file was read. Check against the original.')}</div>}
      <div className="review-label"><label htmlFor="review-text">{t('Kiểm tra văn bản','Review text')}</label>
        <span className={limit?'invalid':''}>{text.length} / 6000</span></div>
      {uncertain&&<div id="ocr-warning" className="invalid" role="alert">
        {t('Có chữ chưa đọc rõ. Đối chiếu với ảnh và sửa nội dung trước khi tiếp tục hoặc tải ảnh rõ hơn.',
          'Some text could not be read reliably. Compare it with the image and correct it before continuing, or upload a clearer image.')}
      </div>}
      <textarea id="review-text" disabled={busy} value={text} onChange={e=>change(e.target.value)}
        aria-invalid={needsCorrection} aria-describedby={uncertain?'ocr-warning':undefined}
        placeholder={image?t('Văn bản trích xuất sẽ hiện ở đây để bạn sửa.','Review and correct the extracted text here.'):t('Dán văn bản hoặc dữ liệu CSV…','Paste notes or CSV rows here…')}/>
      {limit&&<small className="invalid">{t('Rút gọn văn bản trước khi chạy.','Shorten the text before running.')}</small>}
      <label className="report-consent"><input type="checkbox" disabled={blocked} checked={ready} onChange={e=>review(e.target.checked)}/>
        {t('Tôi đã kiểm tra và chỉ dùng dữ liệu giả lập.','I reviewed the text and used only synthetic data.')}</label>
      <p>{t('Văn bản đã kiểm tra được gửi tới nhà cung cấp AI. Báo cáo và trích dẫn lưu trong Hoạt động của tài khoản. Tối đa 20 dòng.',
        'Reviewed text goes to the configured AI provider. Shared Activity saves the report and excerpts. Up to 20 rows.')}</p>
      {error&&<p className="invalid" role="alert">{error}</p>}
    </div>
    <div className="report-actions"><button onClick={close}>{t('Hủy','Cancel')}</button>
      <button disabled={blocked||!ready} onClick={()=>void submit()} aria-live="polite">
        {loading||progress?<><LoaderCircle size={17}/>{progress||t('Đang tải…','Loading…')}</>:<>{t('Tạo báo cáo','Generate report')}<ArrowRight size={16}/></>}</button></div>
    </>}
  </dialog>,document.body)
}
