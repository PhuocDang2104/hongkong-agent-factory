import { useLayoutEffect, useRef, type RefObject } from 'react'
import { MousePointer2 } from 'lucide-react'
import { scoped } from './employee'
import { useLanguage } from './language'
import './assembly.css'

export function proactiveFor(id:string) {
  try { return localStorage.getItem(scoped('atoms.proactive.'+id)) !== '0' }
  catch { return true }
}

type Props = {
  stage: RefObject<HTMLDivElement | null>
  request: RefObject<string>
  desk: string
  version: number
  links: {source:string; target:string; id:string}[]
}

// Animate only the first presentation in the tab that requested this build.
// React Flow retains ownership of geometry, edges, the graph and its undo stack.
export function Assembly({stage, request, desk, version, links}:Props) {
  const ref = useRef<HTMLDivElement>(null)
  const {t} = useLanguage()
  const connections = JSON.stringify(links.map(e => [e.id, e.source, e.target]))
  useLayoutEffect(() => {
    const pointer = ref.current
    const root = stage.current ?? pointer?.closest<HTMLDivElement>('.flow-stage')
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    if (!root || !pointer || !version || request.current !== desk) return
    if (preference.matches || root.closest('.still') || !proactiveFor(desk)) {
      request.current = ''
      return
    }
    const cancel = new AbortController()
    const animations:Animation[] = []
    let timer = 0
    function stop() {
      cancel.abort()
      clearTimeout(timer)
      animations.forEach(a => a.cancel())
      root?.removeAttribute('data-assembling')
      pointer?.removeAttribute('data-visible')
    }
    root.dataset.assembling = 'true'
    for (const event of ['pointerdown','keydown','wheel']) {
      window.addEventListener(event, stop, {once:true, capture:true, signal:cancel.signal})
    }
    preference.addEventListener('change', stop, {signal:cancel.signal})
    // Let StrictMode remount and the viewport fit before measuring any position.
    queueMicrotask(() => { if (!cancel.signal.aborted && request.current === desk) request.current = '' })
    const wire: string[][] = JSON.parse(connections)
    const box = (x:number,y:number) => 'translate3d('+x+'px,'+y+'px,0)'
    function play(surface:HTMLDivElement, cursor:HTMLDivElement, retries:number) {
      const elements = Array.from(surface.querySelectorAll<HTMLElement>('.react-flow__node'))
      const rect = surface.getBoundingClientRect()
      if (!elements.length || !rect.width || elements.some(node => !node.offsetWidth || getComputedStyle(node).visibility==='hidden')) {
        if (retries) timer = window.setTimeout(() => play(surface,cursor,retries-1),60)
        else stop()
        return
      }
      const sequence:HTMLElement[] = []
      const remaining = new Set(elements)
      while (remaining.size) {
        const next = elements.find(el => remaining.has(el) && !wire.some(([,s,d]) =>
          d===el.dataset.id && elements.some(n=>n.dataset.id===s && remaining.has(n))))
        if (!next) return stop()
        sequence.push(next)
        remaining.delete(next)
      }
      const timing = Math.min(640, Math.max(225, 4700 / sequence.length))
      let x = rect.width - 65, y = Math.min(80,rect.height / 4)
      cursor.dataset.visible = 'true'
      const reveal = (el:Element, index:number) => {
        animations.push(el.animate([{opacity:0},{opacity:1}],{
          duration:220, delay:index*timing+timing*.57, fill:'both',
        }))
      }
      const edges = Array.from(surface.querySelectorAll('.react-flow__edge'))
      for (const [i,el] of sequence.entries()) {
        reveal(el,i)
        for(const edge of edges) {
          if(wire.some(([id,,to])=>to===el.dataset.id && edge.getAttribute('data-testid')==='rf__edge-'+id)) reveal(edge,i)
        }
      }
      function place(i:number) {
        const el = sequence[i]
        if (!el || !el.isConnected) return stop()
        const bounds = el.getBoundingClientRect()
        const tx = bounds.left-rect.left+bounds.width*.62
        const ty = bounds.top-rect.top+bounds.height*.48
        const name = el.querySelector('strong')?.textContent ?? ''
        cursor.querySelector('span')!.textContent = name
        cursor.querySelector('small')!.textContent = (i+1)+' / '+sequence.length
        cursor.dataset.flip = String(tx > rect.width - 190)
        const target = box(tx,ty)
        animations.push(cursor.animate([
          {transform:box(x,y)}, {transform:box(tx-14,ty-20),offset:.52},
          {transform:target,offset:.71}, {transform:target}
        ],{duration:timing,easing:'cubic-bezier(.26,.7,.26,1)',fill:'forwards'}))
        const block = el.querySelector('.skill-block')
        if (block) animations.push(block.animate([
          {transform:'translate(-22px,-24px) scale(.83)',boxShadow:'0 10px 28px #265cff47'},
          {transform:'translate(0,2px) scale(1.04)',offset:.7},{transform:'none'}
        ],{delay:timing*.53,duration:timing*.49,easing:'ease-out'}))
        x=tx
        y=ty
        timer = window.setTimeout(()=>place(i+1), timing + (i===sequence.length-1 ? 270 : 0))
      }
      place(0)
    }
    timer = window.setTimeout(()=>play(root,pointer,10),190)
    return stop
  }, [stage, request, desk, version, connections])
  return <div className="build-pointer" ref={ref} aria-hidden="true">
    <MousePointer2 fill="currentColor"/><div><b>{t('Đang ráp','Building')}</b><small/><span/></div>
  </div>
}
