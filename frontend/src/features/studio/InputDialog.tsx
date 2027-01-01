import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, FileUp, LoaderCircle, Table2, X } from 'lucide-react'
import type { Desk } from './operations'
import type { ReportRule, ReportTable } from './inputReport'
import { account } from './shared'
import { useLanguage } from './language'
import { readSource, UncertainScan } from './readSource'
import './input-dialog.css'

type Props={desk:Desk;kinds:string[];rules?:ReportRule[];close:()=>void;finish:(table:ReportTable)=>Promise<void>}
export function InputDialog({desk,kinds,rules,close,finish}:Props) {
  const {t,vi}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const active=useRef<AbortController|undefined>(undefined)
  const [text,setText]=useState('')
  const [uncertain,setUncertain]=useState('')
  const [error,setError]=useState('')
  const [progress,setProgress]=useState('')
  const [file,setFile]=useState('')
  const [image,setImage]=useState(kinds.includes('imageInput'))
  const [ready,review]=useState(false)
  const fields=desk.session.versions[desk.version-1].spec.fields
  const busy=!!progress
  const limit=text.length>6000
  const needsCorrection=!!uncertain && uncertain.replace(/\s/g,'')===text.replace(/\s/g,'')
  const blocked=busy||!text.trim()||limit||needsCorrection
  useEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    return ()=>{active.current?.abort();modal.close()}
  },[])
  function change(value:string){
    setText(value)
    setError('')
    review(false)
  }
  async function load(file?:File){
    if(!file||busy)return
    const controller=active.current=new AbortController()
    setProgress(image?t('Đang đọc ảnh…','Reading image…'):t('Đang đọc…','Reading…'))
    setFile('')
    setUncertain('')
    change('')
    try{
      const value=await readSource(file,image,controller.signal,n=>setProgress('OCR · '+n+'%'))
      if(controller.signal.aborted)return
      setFile(file.name)
      change(value)
    }catch(e){
      if(controller.signal.aborted)return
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
      const table=await account.report(desk.id,desk.version,vi?'vi':'en',text.trim(),controller.signal,rules)
      if(controller.signal.aborted)return
      await finish(table)
    }catch(e){
      const code=(e as {code?:number}).code
      setError(code===422?t('Chưa xác minh được từng dòng. Kiểm tra nội dung và các cột, chia nhỏ danh sách trên 20 dòng rồi thử lại.','Could not verify every row. Check the source and columns, split lists over 20 records, then retry.'):
        code===409?t('Phiên bản đã thay đổi. Mở lại Canvas.','Version changed. Reopen Canvas.'):
          t('Chưa tạo được báo cáo. Văn bản vẫn ở đây để bạn thử lại.','Report unavailable. Your text is here for another try.'))
    } finally {setProgress('')}
  }
  return createPortal(<dialog ref={dialog} aria-labelledby="report-heading" className="report-input" onCancel={close}>
    <div className="report-heading"><span><Table2 size={21}/></span><div><small>{t('ĐẦU VÀO','RUN INPUT')}</small><h2 id="report-heading">{desk.title}</h2></div>
      <button onClick={close} aria-label={t('Đóng','Close')}><X size={19}/></button></div>
    <div className="report-body">
      <div className="report-columns">{fields.map(f=><span key={f.name}>{f.name}</span>)}</div>
      {kinds.length>1&&<div className="report-switch" role="group" aria-label={t('Nguồn dữ liệu','Input type')}>{[true,false].map(img=><button key={String(img)} disabled={busy} aria-pressed={image===img}
        onClick={()=>{if(img!==image){setImage(img);change('');setFile('');setUncertain('')}}}>{img?t('Ảnh','Image'):t('Văn bản / CSV','Text / CSV')}</button>)}</div>}
      <label className="report-drop" onDrop={e=>{e.preventDefault();void load(e.dataTransfer.files[0])}} onDragOver={e=>e.preventDefault()}>
        <FileUp size={24}/>
        <strong>{file||(image?t('Mở hoặc thả ảnh','Choose or drop an image'):t('Mở hoặc thả tệp','Choose or drop a file'))}</strong>
        <small>{image?'PNG, JPEG · 5 MB':'TXT, CSV · UTF-8'}</small>
        <input type="file" accept={image?'image/png,image/jpeg':'.txt,.csv'} disabled={busy}
          onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
      </label>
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
      <p>{t('Tệp ở lại trên máy. Văn bản được gửi tới nhà cung cấp AI. Báo cáo và trích dẫn lưu trong Hoạt động của tài khoản. Tối đa 20 dòng.',
        'Files stay on this device. Reviewed text goes to the configured AI provider. Shared Activity saves the report and excerpts. Up to 20 rows.')}</p>
      {error&&<p className="invalid" role="alert">{error}</p>}
    </div>
    <div className="report-actions"><button onClick={close}>{t('Hủy','Cancel')}</button>
      <button disabled={blocked||!ready} onClick={()=>void submit()} aria-live="polite">
        {busy?<><LoaderCircle size={17}/>{progress}</>:<>{t('Tạo báo cáo','Generate report')}<ArrowRight size={16}/></>}</button></div>
  </dialog>,document.body)
}
