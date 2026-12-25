import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Check, Layers, MousePointer2, Square, UserRound } from 'lucide-react'
import { useLanguage } from '../language'
import './pointer.css'

export type CursorCue = {
  state: 'idle' | 'thinking' | 'point' | 'drag' | 'done' | 'waiting'
  target?: string
  from?: string
  to?: string
  label: string
  ghost?: string
  port?: 'source' | 'target'
  center?: boolean
  step?: string
  onStop?: () => void
}

// Pip from the Recorder Workspace, adapted to a small Canvas cursor badge.
function Pip() {
  return <svg className="cursor-pip" viewBox="0 0 128 128" aria-hidden="true">
    <path fill="#96D8FF" d="M53 36C69 32 91 40 112 21Q121 14 120 29Q119 53 99 65L74 77Z"/>
    <path fill="#1638CC" d="M104 59C107 82 91 103 77 108C51 118 21 107 14 82Q22 44 64 41Z"/>
    <path fill="#265BFF" d="M7 75C7 46 27 26 55 26C76 25 86 43 115 32C122 29 126 33 121 42Q119 47 112 52C130 49 126 62 112 70Q103 75 92 77Q77 101 46 104C25 106 7 94 7 75Z"/>
    <g className="cursor-wing">
      <path fill="#1638CC" d="M72 82C81 63 98 65 111 62Q123 59 120 72C118 84 105 92 89 92Q68 91 72 82Z"/>
      <path fill="#729AFF" d="M71 79Q78 67 103 65Q116 63 110 73Q103 83 84 85Q67 86 71 79Z"/>
    </g>
    <g fill="white">
      <rect x="24" y="54" width="13" height="26" rx="6.5" transform="rotate(9 30 67)"/>
      <rect x="49" y="50" width="14" height="27" rx="7" transform="rotate(9 56 63)"/>
    </g>
  </svg>
}

const editorSelector = '.studio .workflow-editor'
const stageSelector = '.supplier-board, .flow-stage'
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(x, high))

// Resolve application IDs only. No model-provided selectors, screen capture or synthetic clicks.
function findTask(root: HTMLElement, id?: string) {
  if (!id) return null
  if (id === '$add') return root.querySelector('.flow-bar .flow-action')
  const host = root.querySelector('.react-flow__node[data-id="' + CSS.escape(id.replace(/:gate$/, '')) + '"]')
  if (!host) return null
  if (id.endsWith(':gate')) return host.querySelector('.review-owner') ?? host
  return host.querySelector('.supplier-tile,.skill-block') ?? host
}

function findWire(root: HTMLElement, from?: string, to?: string) {
  if (!from || !to || from === to) return null
  const key = 'rf__edge-' + from + (root.classList.contains('supplier-editor') ? '-' : '>') + to
  return root.querySelector<SVGPathElement>('[data-testid="' + CSS.escape(key) + '"] .react-flow__edge-path')
}

function trackCue(root: HTMLElement, layer: HTMLDivElement, cue: CursorCue) {
  const badge = layer.querySelector<HTMLElement>('.cursor-id')!
  const speech = layer.querySelector<HTMLElement>('.cursor-note')
  const ghost = layer.querySelector<HTMLElement>('.cursor-ghost')
  let focused: Element | null = null
  let frame = 0
  function position() {
    frame = 0
    const stage = root.querySelector(stageSelector)?.getBoundingClientRect()
    const area = layer.getBoundingClientRect()
    // Assembly owns the visible cursor while placing a newly compiled graph.
    if (!stage?.width || !stage.height || !area.width || root.querySelector('[data-assembling]')) {
      layer.style.visibility = 'hidden'
      return
    }
    const wire = cue.port ? null : findWire(root, cue.from, cue.to)
    const task = findTask(root, cue.target ?? cue.to)
    const port = cue.port && task?.querySelector('.react-flow__handle.' + cue.port)
    const target = wire ?? (port || task)
    if (target !== focused) {
      focused?.removeAttribute('data-pip-focus')
      focused = target
      focused?.setAttribute('data-pip-focus', '')
    }
    const rect = target?.getBoundingClientRect()
    const toolbar = cue.target === '$add'
    const left = stage.left - area.left + 6
    const right = stage.right - area.left - 6
    const top = (toolbar ? 0 : stage.top - area.top) + 6
    const bottom = stage.bottom - area.top - 6
    let x = right - badge.offsetWidth - 39
    let y = top + (stage.height > 350 ? 42 : 6)
    if (rect) {
      const middle = port || wire || cue.center || cue.state === 'drag'
      x = rect.left - area.left + rect.width * (middle ? .5 : .85)
      y = rect.top - area.top + rect.height * (middle ? .5 : toolbar ? .75 : .18)
    }
    const flip = x + badge.offsetWidth + 19 > right
    x = clamp(x, left + (flip ? 22 : 0), right - (flip ? 0 : 22))
    y = clamp(y, top, bottom - 24)
    const side = (width: number) => clamp(flip ? -width - 16 : 16, left - x, right - x - width)
    badge.style.left = side(badge.offsetWidth) + 'px'
    badge.style.top = Math.min(16, bottom - y - badge.offsetHeight) + 'px'
    if (speech) {
      speech.style.left = side(speech.offsetWidth) + 'px'
      speech.style.top = (y - top >= speech.offsetHeight + 10 ? -speech.offsetHeight - 8 :
        Math.min(52, bottom - y - speech.offsetHeight)) + 'px'
    }
    if (ghost) ghost.style.left = clamp(-ghost.offsetWidth / 2, left - x, right - x - ghost.offsetWidth) + 'px'
    // During a connection preview the edge does not exist yet. Follow the real
    // ports, including the vertical layout and changes to canvas pan and zoom.
    const trace = layer.querySelector('path.cursor-wire')
    if (trace && cue.from) {
      const origin = findTask(root,cue.from)?.querySelector('.react-flow__handle.source')?.getBoundingClientRect()
      if (origin) trace.setAttribute('d', 'M'+(origin.left-area.left+origin.width/2)+' '+(origin.top-area.top+origin.height/2)+' L'+x+' '+y)
    }
    layer.dataset.flip = String(flip)
    layer.style.setProperty('--pip-x', x + 'px')
    layer.style.setProperty('--pip-y', y + 'px')
    layer.style.visibility = 'visible'
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(position) }
  const resize = new ResizeObserver(schedule)
  resize.observe(root)
  resize.observe(badge)
  if (speech) resize.observe(speech)
  // React Flow pans and zooms via transforms, which do not trigger ResizeObserver.
  const changes = new MutationObserver(records => {
    if (records.some(record => !layer.contains(record.target))) schedule()
  })
  changes.observe(root, { childList:true, subtree:true, attributes:true, attributeFilter:['style','data-assembling'] })
  window.addEventListener('scroll', schedule, true)
  position()
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule, true)
    resize.disconnect()
    changes.disconnect()
    focused?.removeAttribute('data-pip-focus')
  }
}

export function Pointer({cue,ghostIcon,name='ATOMS',anchor}: {
  cue:CursorCue;ghostIcon?:ReactNode;name?:string;anchor?:RefObject<HTMLDivElement|null>
}) {
  const { t } = useLanguage()
  const layer = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const connect = () => setHost(document.querySelector<HTMLElement>(editorSelector))
    connect()
    const watcher = new MutationObserver(records => {
      if (records.some(r => [...r.addedNodes,...r.removedNodes].some(n =>
        n instanceof Element && (n.matches('.workflow-editor') || n.querySelector('.workflow-editor'))))) connect()
    })
    watcher.observe(document.querySelector('.studio') ?? document.body, {childList:true,subtree:true})
    return () => watcher.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (host && layer.current) return trackCue(host, layer.current, cue)
  }, [host, cue])
  if (!host) return null
  const approval = /hitl|human|duyệt|approval/i.test(cue.ghost ?? '')
  const stop = t('Dừng thao tác', 'Stop action') + ' (Esc)'
  return createPortal(<div className="canvas-pointer" ref={layer} data-state={cue.state} data-target={cue.target}>
    {cue.port==='target' && cue.from && <svg className="cursor-wire-layer" aria-hidden="true">
      <path className="cursor-wire" pathLength="1"/>
    </svg>}
    <div className="cursor-anchor" ref={anchor}>
      <MousePointer2 className="cursor-arrow" size={26} fill="currentColor" aria-hidden="true"/>
      {cue.state === 'drag' && cue.ghost && <div className="cursor-ghost" data-approval={approval} aria-hidden="true">
        {ghostIcon ?? (approval ? <UserRound size={16}/> : <Layers size={16}/>)}<span>{cue.ghost}</span>
      </div>}
      <div className="cursor-id">
        <Pip/><strong>{name}</strong>
        {cue.step && <span>{cue.step}</span>}
        {cue.state === 'thinking' && <i aria-hidden="true"/>}
        {cue.state === 'done' && <Check size={14} aria-hidden="true"/>}
        {cue.onStop && <button type="button" aria-label={stop} title={stop} onClick={cue.onStop}>
          <Square size={9} fill="currentColor"/>
        </button>}
      </div>
      {cue.label && <div className="cursor-note" role="status">{cue.label}</div>}
    </div>
  </div>, host)
}
