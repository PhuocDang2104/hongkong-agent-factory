import { useEffect, useRef, useState } from 'react'
import { Expand, GitBranch, Minus, Plus, X } from 'lucide-react'
import { useLanguage } from './language'

const cache = new Map<string,string>()
let queue = Promise.resolve()

function render(code:string, dark:boolean):Promise<string> {
  const key = Number(dark) + code
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  return new Promise(resolve=>{
    const worker = new Worker(new URL('./diagramWorker.ts', import.meta.url), {type:'module'})
    const finish = (url:string) => {
      clearTimeout(timer)
      worker.terminate()
      if (url) {
        if (cache.size >= 18) cache.delete(cache.keys().next().value!)
        cache.set(key,url)
      }
      resolve(url)
    }
    const timer = setTimeout(()=>finish(''),7500)
    worker.onmessage = e => finish(e.data)
    worker.onerror = () => finish('')
    worker.postMessage({code,dark})
  })
}

export function ChatDiagram({code}:{code:string}) {
  const { t } = useLanguage()
  const box = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [url,setUrl] = useState<string>()
  const [scale,setScale] = useState(1)
  const name = t('Sơ đồ','Diagram')
  const zoom = t('Phóng to sơ đồ','Expand diagram')
  useEffect(()=>{
    const element = box.current!
    const theme = element.closest('.studio')
    let active = true
    function paint() {
      if (code.length>6000 || code.split('\n').length>130 ||
          !/^(?:flowchart|graph|classDiagram|sequenceDiagram|stateDiagram(?:-v2)?|erDiagram|xychart(?:-beta)?)\b/.test(code)) {
        setUrl('')
        return
      }
      queue = queue.then(async()=>{
        if (!active) return
        const img = await render(code,!!theme?.classList.contains('evening')).catch(()=>'')
        if (active) setUrl(img)
      })
    }
    const observer = new MutationObserver(paint)
    const lazy = new IntersectionObserver(([entry])=>{
      if (!entry.isIntersecting) return
      lazy.disconnect()
      if (theme) observer.observe(theme,{attributes:true,attributeFilter:['class']})
      paint()
    },{rootMargin:'180px'})
    lazy.observe(element)
    return ()=>{active=false; lazy.disconnect();observer.disconnect()}
  },[code])

  return <figure className="reply-diagram" ref={box}>
    <header><GitBranch/>{name}
      {url && <button aria-label={zoom} title={zoom} type="button" onClick={()=>dialog.current?.showModal()}><Expand/></button>}
    </header>
    {url ? <button type="button" className="reply-preview" aria-label={t('Mở sơ đồ','View diagram')}
      onClick={()=>dialog.current?.showModal()}><img alt={name} src={url} onError={()=>setUrl('')}/></button>
      : url === undefined ? <p role="status">{t('Đang vẽ sơ đồ…','Drawing diagram…')}</p> : <pre>{code}</pre>}
    {url && <dialog ref={dialog} aria-label={name} onKeyDown={e=>e.stopPropagation()} onClose={()=>setScale(1)}>
      <header><GitBranch/>{name}
        <button type="button" aria-label={t('Thu nhỏ','Zoom out')} disabled={scale<=1}
          onClick={()=>setScale(s=>s-.5)}><Minus/></button>
        <span>{Math.round(scale*100)}%</span>
        <button type="button" aria-label={t('Phóng to','Zoom in')} disabled={scale>=4}
          onClick={()=>setScale(s=>s+.5)}><Plus/></button>
        <button type="button" aria-label={t('Đóng sơ đồ','Close diagram')} onClick={()=>dialog.current?.close()}><X/></button>
      </header>
      <div className="reply-pan" tabIndex={0}><img alt={name} src={url}
        style={{width:scale*100+'%',maxHeight:'calc((80dvh - 60px) * '+scale+')'}}/></div>
    </dialog>}
  </figure>
}
