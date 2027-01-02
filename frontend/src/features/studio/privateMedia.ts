import type {Worker} from 'tesseract.js'
import {maskLocal} from './supplier/privacy'

type Box={x0:number;y0:number;x1:number;y1:number}
type Word={text:string;confidence:number;bbox:Box}
export type ScanLine=Word&{words:Word[]}
const label=/(?:\b(?:hk\s*id|passport|cccd|cmnd|pin|otp|password|passcode|token|secret|cookie|authorization|api.?key|address|email|phone|mobile|full name|customer name|patient|account number)\b|điện thoại|mật khẩu|địa chỉ|họ (?:và )?tên|tên khách hàng|tài khoản|身[份分][證证]|姓名|住址|地址|電話|電郵|密碼|驗證碼)/iu
// A screen can split a label, a name and an ID into different OCR boxes.
// Prefer hiding a whole row or column to sharing a partly recognized identifier.
function sensitive(text:string){
  const normalized=text.normalize('NFKC').replace(/\s+/gu,' ').trim()
  return label.test(normalized)||maskLocal(normalized)!==normalized||/@|:\/\/|(?<![a-z0-9])[a-z]{1,2}[- ]?[\dOIl]{6} *\(?[\dAOIl]\)?\b/i.test(normalized)
}

export function privateRegions(lines:ScanLine[]){
  const headers=lines.filter(l=>label.test(l.text))
  const hidden:Box[]=[],visible:Box[]=[]
  for(const line of lines){
    const {x0,x1,y0,y1}=line.bbox
    const adjacent=headers.some(({bbox:h})=>(
      // Split value on the same line, or underneath a protected column.
      (y0<h.y1&&y1>h.y0&&x0>=h.x1)||(y0>=h.y1&&x0<h.x1+18&&x1>h.x0-18)
    ))
    if(adjacent||sensitive(line.text)||!Number.isFinite(line.confidence)||line.confidence<55){
      hidden.push(line.bbox)
      continue
    }
    for(const word of line.words){
      // A numeric word may have a currency unit elsewhere in its line.
      if(word.confidence>=60&&word.text.trim()&&(/^\d[\d.-]*$/.test(word.text)||!sensitive(word.text)))visible.push(word.bbox)
      else hidden.push(word.bbox)
    }
  }
  return {hidden,visible}
}

export function redraw(source:HTMLCanvasElement,lines:ScanLine[]){
  const {hidden,visible}=privateRegions(lines)
  if(!visible.length)throw Error('PRIVATE_FRAME')
  const out=document.createElement('canvas')
  out.width=source.width
  out.height=source.height
  const ctx=out.getContext('2d')!
  // A page with no OCR boxes, a photo or unclassified whitespace never
  // passes through. Copy only inspected text crops, then cover overlaps.
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,out.width,out.height)
  for(const {x0,y0,x1,y1} of visible){
    const w=x1-x0,h=y1-y0
    ctx.drawImage(source,x0,y0,w,h,x0,y0,w,h)
  }
  ctx.fillStyle='#35383d'
  for(const {x0,y0,x1,y1} of hidden)ctx.fillRect(x0-3,y0-3,x1-x0+6,y1-y0+6)
  return out
}

// One worker per sequential clip or live capture, never reused across sessions.
// Explicitly terminate on revoke/abort, including failures in the local OCR bundle.
export class PrivacyScanner {
  private worker?:Promise<Worker>
  private lifetime=new AbortController()
  close(){
    this.lifetime.abort()
    void this.worker?.then(worker=>worker.terminate()).catch(()=>{})
    this.worker=undefined
  }
  private async start(){
    const {createWorker,OEM,PSM}=await import('tesseract.js')
    this.lifetime.signal.throwIfAborted()
    const base=location.origin+'/ocr'
    const worker=await createWorker(['eng','vie','chi_tra'],OEM.LSTM_ONLY,{
      workerBlobURL:false,workerPath:base+'/worker.min.js',corePath:base+'/tesseract-core-lstm.wasm.js',
      langPath:base,cacheMethod:'none',errorHandler:()=>this.lifetime.abort(),
    })
    try{
      this.lifetime.signal.throwIfAborted()
      await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})
      return worker
    }catch(e){void worker.terminate();throw e}
  }
  async protect(canvas:HTMLCanvasElement,signal:AbortSignal){
    const stop=AbortSignal.any([signal,this.lifetime.signal,AbortSignal.timeout(35000)])
    let fail:()=>void
    const failed=new Promise<never>((_,reject)=>{fail=()=>reject(Error('PRIVACY_SCAN'))})
    stop.addEventListener('abort',fail!,{once:true})
    try{
      stop.throwIfAborted()
      const worker=await Promise.race([this.worker??=this.start(),failed])
      const {data}=await Promise.race([worker.recognize(canvas,{}, {text:true,blocks:true}),failed])
      stop.throwIfAborted()
      const lines=data.blocks?.flatMap(block=>block.paragraphs.flatMap(p=>p.lines))??[]
      return redraw(canvas,lines)
    }catch(e){
      if((e as Error).message==='PRIVATE_FRAME')throw e
      this.close()
      throw Error('PRIVACY_SCAN')
    }finally{stop.removeEventListener('abort',fail!)}
  }
}

// Re-encode into a fresh raster to discard EXIF and embedded source data.
export async function privateImage(file:File,signal:AbortSignal,ext:string,limit=3*1024*1024){
  const head=new Uint8Array(await file.slice(0,8).arrayBuffer())
  const signature=ext==='.png'?[137,80,78,71,13,10,26,10]:[255,216,255]
  if(signature.some((byte,i)=>head[i]!==byte))throw Error('document-format')
  signal.throwIfAborted()
  const scanner=new PrivacyScanner()
  const bitmap=await createImageBitmap(file)
  try{
    if(bitmap.width*bitmap.height>16_000_000)throw Error('document-size')
    const canvas=document.createElement('canvas')
    canvas.width=bitmap.width
    canvas.height=bitmap.height
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0)
    const output=await scanner.protect(canvas,signal)
    const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(
      value=>value?resolve(value):reject(Error('PRIVACY_SCAN')),ext==='.png'?'image/png':'image/jpeg',.9))
    if(blob.size>limit)throw Error('document-size')
    signal.throwIfAborted()
    return blob
  }finally{bitmap.close();scanner.close()}
}
