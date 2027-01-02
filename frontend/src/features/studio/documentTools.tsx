import {useEffect, useState} from 'react'
import {request} from './recorder/flow'
import type {Localize} from './recorder/learn/contracts'
import {useLanguage} from './language'
import {maskLocal} from './supplier/privacy'
import './document-tools.css'

const routes={
  general:{tool:'scnet.general',name:'SCNet General OCR'},
  vision:{tool:'vision.ocr',name:'Qwen · OpenRouter'},
  parse:{tool:'scnet.parse',name:'SCNet Document Parsing'},
  word:{tool:'scnet.convert',name:'SCNet Convert · Word',target:'docx'},
  slides:{tool:'scnet.convert',name:'SCNet Convert · PowerPoint',target:'pptx'},
} as const
export type Reader='default'|keyof typeof routes
type Catalog=Record<string,{status:'available'|'configured'|'experimental'|'disabled';version:number}>
export type Artifact={extension:'docx'|'pptx';data:string}
export type DocumentText={text:string;clipped:boolean;artifact?:Artifact}
export const officeFormats='.pdf,.docx,.xlsx,.pptx'
const images='.png,.jpg,.jpeg'

export function accepted(reader:Reader,kind:string){
  const allowed=kind==='imageInput'?images:kind==='documentInput'?officeFormats:images+','+officeFormats
  const options=reader==='slides'?images:reader==='parse'||reader==='default'?images+','+officeFormats:images+',.pdf'
  return allowed.split(',').filter(ext=>options.split(',').includes(ext)).join(',')
}

export function readerName(reader:Reader){
  return reader==='default'?'ATOMS':routes[reader].name
}

export async function readDocument(file:File, name:string, signal:AbortSignal, reader:Reader, t:Localize, thread?:string){
  if(!file.size||file.size>3*1024*1024)throw Error('document-size')
  const ext=file.name.toLowerCase().match(/\.[a-z]+$/)?.[0]??''
  let source:Blob=file
  if(reader!=='default'){
    if(!accepted(reader,'any').split(',').includes(ext))throw Error('document-format')
    const provider=readerName(reader)
    const image=images.split(',').includes(ext)
    const label=maskLocal(name)
    const consent=image?t('Chỉ dùng dữ liệu giả lập. Gửi ảnh “'+label+'” sau khi che tự động trên máy tới '+provider+'? OCR có thể bỏ sót.',
      'Use only synthetic data. Send “'+label+'” after on-device masking to '+provider+'? OCR can miss details.'):
      t('Chỉ dùng dữ liệu giả lập. Gửi toàn bộ tệp “'+label+'” tới '+provider+' cho lần này?',
        'Use only synthetic data. Send the entire file “'+label+'” to '+provider+' this time?')
    if(!window.confirm(consent))throw Error('cancel')
    if(image){
      signal.throwIfAborted()
      const {privateImage}=await import('./privateMedia')
      source=await privateImage(file,signal,ext)
    }
  }
  const bytes=new Uint8Array(await source.arrayBuffer())
  signal.throwIfAborted()
  let encoded=''
  for(let i=0;i<bytes.length;i+=0x4000)encoded+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
  const data=btoa(encoded)
  if(reader==='default')return request<DocumentText>('learn/attachment',{name,data,...(thread?{thread}:{})},signal)
  const route=routes[reader]
  return request<DocumentText>('learn/document',{
    tool:route.tool,extension:ext.slice(1),confirmed:true,data,...('target' in route?{target:route.target}:{}),
  },signal)
}

export function readerProblem(reason:string,t:Localize){
  switch(reason){
    case 'PRIVATE_FRAME':
    case 'PRIVACY_SCAN':return t('Đã dừng gửi ảnh. Dùng OCR trên máy hoặc chọn ảnh rõ chữ hơn.',
      'Image withheld. Use on-device OCR or choose a clearer image.')
    case 'document-size': return t('Chọn tệp có nội dung, tối đa 3 MB.','Choose a nonempty file up to 3 MB.')
    case 'document-format': return t('Công cụ đã chọn không hỗ trợ định dạng này.','The selected tool does not support this file type.')
    case '422': return t('Không đọc được chữ. Hãy kiểm tra định dạng, khóa tệp và liên kết ngoài.',
      'No readable text. Check the format, file protection and external links.')
    case '403': return t('Công cụ này chưa được bật.','This tool is disabled.')
    case '429': return t('Đang có yêu cầu khác. Thử lại sau nhé.','Busy. Try again shortly.')
    case '504': return t('Đã hết thời gian chờ. Nhà cung cấp có thể vẫn đang xử lý tệp.',
      'Timed out. The provider may still be processing the file.')
    case '502': return t('Dịch vụ không trả kết quả hợp lệ. ATOMS đã dừng xử lý.',
      'The provider did not return a valid result. Processing stopped.')
    default: return t('Không đọc được nội dung. Kiểm tra định dạng và thử tệp không khóa, có lớp chữ.',
      'No readable text. Check the file type and try an unlocked document with embedded text.')
  }
}

type Selection={reader:Reader;change:(reader:Reader)=>void;disabled:boolean;kind:string}
export function DocumentTools({reader,change,disabled,kind}:Selection){
  const {t}=useLanguage()
  const [catalog,set]=useState<Catalog>()
  useEffect(()=>{
    const controller=new AbortController()
    void request<Catalog>('learn/document-tools',undefined,controller.signal)
      .then(result=>{if(!controller.signal.aborted)set(result)})
      .catch(()=>{if(!controller.signal.aborted)set({})})
    return ()=>controller.abort()
  },[])
  const fallback=kind==='imageInput'?t('OCR trên máy','On-device OCR'):kind==='documentInput'
    ?t('ATOMS · đọc trực tiếp','ATOMS · direct parsing'):t('OCR trên máy hoặc đọc trực tiếp tại ATOMS','On-device OCR or ATOMS direct parsing')
  return <div className="document-tools">
    <label>{t('Cách đọc tệp','Document reader')}
      <select value={reader} disabled={disabled} onChange={e=>change(e.target.value as Reader)}>
        <option value="default">{fallback}</option>
        {(Object.keys(routes) as (keyof typeof routes)[]).filter(key=>accepted(key,kind)).map(key=>{
          const {name,tool}=routes[key]
          const item=catalog?.[tool]
          const enabled=item?.version===1&&['configured','experimental'].includes(item.status)
          const status=!catalog?t('Đang kiểm tra','Checking'):!item?t('Chưa xác minh','Unverified'):!enabled?t('Chưa bật','Disabled'):
            item.status==='experimental'?t('Thử nghiệm','Experimental'):t('Đã cấu hình','Configured')
          return <option key={key} value={key} disabled={!enabled}>{name} · {status}</option>
        })}
      </select>
    </label>
    <small>{reader==='default'?(kind==='imageInput'?t('Ảnh ở lại trên máy.','Images stay on your device.'):
      t('ATOMS đọc phần chữ có sẵn trong tài liệu.','ATOMS reads embedded document text.')):
      accepted(reader,kind)+' · 3 MB · '+t('Chỉ gửi sau khi bạn xác nhận từng tệp.','Confirm each file before sending.')}</small>
  </div>
}

export function DownloadConversion({artifact}:{artifact:Artifact}){
  const {t}=useLanguage()
  function save(){
    const raw=Uint8Array.from(atob(artifact.data),c=>c.charCodeAt(0))
    const url=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}))
    const a=document.createElement('a')
    a.href=url
    a.download='converted.'+artifact.extension
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <button type="button" onClick={save}>{t('Tải bản chuyển đổi','Download conversion')} · {artifact.extension.toUpperCase()}</button>
}
