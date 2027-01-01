import type { Page } from 'tesseract.js'

type Scan = Pick<Page,'text'|'confidence'|'blocks'>

export class UncertainScan extends Error {
  constructor(readonly text:string){super('uncertain-ocr')}
}

// Keep newlines, identifiers and the spaces in Latin names. Tesseract adds
// segmentation spaces between Han characters and inside CJK dates.
function joinHan(text:string) {
  return text.replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu,'$1')
    .replace(/(\d) +(?=[年月日])/g,'$1')
    .replace(/([年月]) +(?=\d)/g,'$1')
}

export function reviewedScan(scan: Scan) {
  const text=joinHan(scan.text.replace(/^[ \r\n]+|[ \r\n]+$/g,''))
  if(!text.trim())throw Error('ocr')
  // A confident page can still have a corrupted line or unreadable identifier.
  // Punctuation alone is often low-confidence even on a clean source.
  const weak=scan.blocks?.some(b=>b.paragraphs.some(p=>p.lines.some(line=>
    (line.confidence<60&&/[\p{L}\p{N}]/u.test(line.text)) ||
    line.words.some(word=>word.confidence<40&&/[\p{L}\p{N}]/u.test(word.text)))))
  if(!Number.isFinite(scan.confidence)||scan.confidence<75||weak||text.includes('\ufffd'))throw new UncertainScan(text)
  return text
}

export async function readSource(file: File, image: boolean, signal: AbortSignal, update:(n:number)=>void) {
  if(!file.size || file.size > (image ? 5*1024*1024 : 24000))throw Error('size')
  if(!image){
    if(!/\.(csv|txt)$/i.test(file.name))throw Error('format')
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if(!text.trim()||text.includes('\0'))throw Error('format')
    return text
  }
  const head=new Uint8Array(await file.slice(0,8).arrayBuffer())
  const signature=file.type==='image/png'?[137,80,78,71,13,10,26,10]:file.type==='image/jpeg'?[255,216,255]:[]
  if(!signature.length||signature.some((n,i)=>head[i]!==n))throw Error('format')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  try{
    if(bitmap.width*bitmap.height>16_000_000)throw Error('size')
    const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.round(bitmap.width*scale)
    canvas.height=Math.round(bitmap.height*scale)
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  }finally{bitmap.close()}
  const stop=AbortSignal.any([signal,AbortSignal.timeout(60000)])
  const first=await recognize(canvas,['eng','vie','chi_tra'],stop,update)
  // Latin models can win individual tokens on a Chinese page, even for dates.
  // Use the traditional model first for that script, retaining English for IDs.
  if(/\p{Script=Han}/u.test(first.text)){
    const second=await recognize(canvas,['chi_tra','eng'],stop,update)
    if(second.confidence>=first.confidence&&/\p{Script=Han}/u.test(second.text)){
      return reviewedScan(second)
    }
  }
  return reviewedScan(first)
}

async function recognize(canvas:HTMLCanvasElement,langs:string[],stop:AbortSignal,update:(n:number)=>void) {
  const {createWorker,OEM}=await import('tesseract.js')
  stop.throwIfAborted()
  const base=location.origin+'/ocr'
  let fail:()=>void
  const failed=new Promise<never>((_,reject)=>{fail=()=>reject(Error('ocr'))})
  const creating=createWorker(langs,OEM.LSTM_ONLY,{
    workerBlobURL:false,workerPath:base+'/worker.min.js',corePath:base+'/tesseract-core-lstm.wasm.js',
    langPath:base,cacheMethod:'none',errorHandler:()=>fail(),
    logger:m=>{if(m.status==='recognizing text')update(Math.round(m.progress*100))},
  })
  stop.addEventListener('abort',fail!,{once:true})
  try{
    const worker=await Promise.race([creating,failed])
    const {data}=await Promise.race([worker.recognize(canvas,{}, {text:true,blocks:true}),failed])
    return data
  }finally{
    stop.removeEventListener('abort',fail!)
    void creating.then(worker=>worker.terminate()).catch(()=>{})
  }
}
