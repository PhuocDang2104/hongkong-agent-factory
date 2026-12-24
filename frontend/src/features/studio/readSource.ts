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
  const {createWorker,OEM}=await import('tesseract.js')
  signal.throwIfAborted()
  const base=location.origin+'/ocr'
  const stop=AbortSignal.any([signal,AbortSignal.timeout(60000)])
  let fail:()=>void
  const failed=new Promise<never>((_,reject)=>{fail=()=>reject(Error('ocr'))})
  const creating=createWorker(['eng','vie'],OEM.LSTM_ONLY,{
    workerBlobURL:false,workerPath:base+'/worker.min.js',corePath:base+'/tesseract-core-lstm.wasm.js',
    langPath:base,cacheMethod:'none',errorHandler:()=>fail(),
    logger:m=>{if(m.status==='recognizing text')update(Math.round(m.progress*100))},
  })
  stop.addEventListener('abort',fail!,{once:true})
  try{
    const worker=await Promise.race([creating,failed])
    const {data}=await Promise.race([worker.recognize(canvas),failed])
    if(!data.text.trim())throw Error('ocr')
    return data.text.trim()
  }finally{
    stop.removeEventListener('abort',fail!)
    void creating.then(worker=>worker.terminate()).catch(()=>{})
  }
}
