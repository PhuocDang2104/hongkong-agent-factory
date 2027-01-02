import {useEffect, useRef, useState} from 'react'
import {readDocument,readerProblem,type Reader,type DocumentText} from '../documentTools'
import type {Localize} from '../recorder/learn/contracts'
import {maskLocal} from '../supplier/privacy'

export const formats='.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json,.png,.jpg,.jpeg'
type Reference=DocumentText&{id:string;name:string;reader:Reader;sent?:boolean}
export type AttachmentLabel=Pick<Reference,'id'|'name'|'clipped'>

// Keep the active payload tab-local. A stored turn gets display metadata only.
export function attachmentLabels(items:Reference[]):AttachmentLabel[]{
  return items.filter(item=>!item.sent).map(({id,name,clipped})=>({id,name,clipped}))
}
const maxText=60000
const total=120000

export async function readFile(file:File,signal:AbortSignal,reader:Reader='default',t:Localize=(_vi,en)=>en,thread?:string){
  const suffix=file.name.toLowerCase().match(/\.[a-z]+$/)?.[0]??''
  if(!formats.split(',').includes(suffix)||file.name.length>180)throw Error('format')
  const image=['.png','.jpg','.jpeg'].includes(suffix)
  if(!file.size||file.size>(image?5:3)*1024*1024)throw Error(reader==='default'?'size':'document-size')
  const name=maskLocal(file.name)
  if(image&&reader==='default'){
    const {readSource}=await import('../readSource')
    const raw=await readSource(file,true,signal,()=>{})
    // Link equal identifiers across text, images and spreadsheets at the same
    // first-party ingress. No original pixels, filename or provider request.
    const text=raw.slice(0,maxText)
    if(!thread)return {name,text:maskLocal(text),clipped:raw.length>maxText}
    const fileText=new File([text],'scan.txt',{type:'text/plain'})
    const scan=await readDocument(fileText,fileText.name,signal,'default',t,thread)
    return {name,text:scan.text,clipped:scan.clipped||raw.length>maxText}
  }
  const value=await readDocument(file,name,signal,reader,t,thread)
  return {name,...value}
}

export function useReferences(scope:string,t:Localize,thread?:string){
  const [state,set]=useState<{scope:string;items:Reference[];problem?:string;loading?:string}>({scope,items:[]})
  const current=state.scope===scope?state:{scope,items:[]}
  const abort=useRef<AbortController|undefined>(undefined)
  const picker=useRef<HTMLInputElement>(null)
  const {items,problem,loading}=current
  useEffect(()=>()=>{abort.current?.abort();abort.current=undefined},[scope])
  function clear(){
    abort.current?.abort()
    abort.current=undefined
    set({scope,items:[]})
  }
  async function attach(files:File[],reader:Reader='default'){
    if(abort.current||!files.length)return
    if(files.length+items.length>5){
      set({scope,items,problem:t('Mỗi lượt dùng tối đa 5 tệp.','Use up to 5 files at once.')})
      return
    }
    const controller=new AbortController()
    abort.current=controller
    const next=[...items]
    const issues:string[]=[]
    try{
      for(const file of files){
        const label=maskLocal(file.name)
        set({scope,items:[...next],loading:label})
        try{
          const ref=await readFile(file,controller.signal,reader,t,thread)
          if(controller.signal.aborted)return
          if(next.reduce((n,x)=>n+x.text.length,0)+ref.text.length>total)throw Error('full')
          next.push({...ref,id:crypto.randomUUID(),reader})
        }catch(e){
          if(controller.signal.aborted)return
          const reason=(e as Error).message
          if(reason==='cancel')continue
          if(reader!=='default'&&reason!=='full'){
            issues.push(label+' · '+readerProblem(reason,t))
            continue
          }
          issues.push(label+' · '+(reason==='size'?t('Tệp rỗng hoặc quá lớn. Tối đa 3 MB, ảnh 5 MB.','Empty or too large. Limit 3 MB, images 5 MB.')
            :reason==='format'?t('Hỗ trợ PDF, DOCX, XLSX, PPTX, CSV, TSV, TXT, MD, JSON, PNG và JPEG.','Use PDF, DOCX, XLSX, PPTX, CSV, TSV, TXT, MD, JSON, PNG or JPEG.')
            :reason==='full'?t('Tổng nội dung vượt 120.000 ký tự. Hãy bỏ bớt tệp.','Over 120,000 characters. Remove a file first.')
            :reason==='429'?t('Đang có yêu cầu khác. Thử lại sau nhé.','Busy. Try again shortly.')
            :reason==='uncertain-ocr'?t('Có chữ chưa đọc rõ. Tải ảnh rõ hơn hoặc dán nội dung đã kiểm tra.','Some text could not be read reliably. Upload a clearer image or paste the verified text.')
            :t('Không đọc được chữ. Thử tệp không khóa hoặc ảnh rõ hơn.','No readable text. Try an unlocked file or clearer image.')))
        }
      }
      set({scope,items:next,problem:issues.join(' ')})
    }finally{
      if(abort.current===controller)abort.current=undefined
    }
  }
  function sent(){
    if(items.some(item=>!item.sent))set({scope,items:items.map(item=>({...item,sent:true}))})
  }
  return {items,picker,loading,problem,attach,clear,sent,pending:attachmentLabels(items),
    key:items.map(x=>x.id).join('|'),
    payload:items.map(({name,text,clipped})=>({name,text,clipped})),
    remove:(id:string)=>set({scope,items:items.filter(x=>x.id!==id)}),
    dismiss:()=>set({scope,items})}
}

export async function studioContext(){
  const {loadWorkspace}=await import('../factory')
  const summaries=loadWorkspace().sessions.filter(s=>s.kind!=='worker'&&s.versions.length).slice(0,6).map(s=>{
    const spec=s.versions.at(-1)!.spec
    return spec.title+' ('+spec.fields.map(field=>field.name).join(', ')+')'
  })
  return summaries.length?maskLocal('Studio agents and field names only: '+summaries.join(' · ')).slice(0,1600):''
}
