import { Vector3, type PerspectiveCamera } from 'three'
import { slots } from './Bays'

type Drag = {
  id: number
  slot: number
  x: number
  y: number
  moving: boolean
  label: HTMLElement
}

// Keep mouse, pen and touch moves on the same projected floor, even while the camera is rotated.
export function deskInteraction(
  host: HTMLElement, canvas: HTMLCanvasElement, camera: PerspectiveCamera,
  enabled: () => boolean, hit: (e: PointerEvent) => string,
  enter: (key: string) => void, move: (from: number, to: number) => void, signal: AbortSignal,
) {
  const capture = { capture: true, signal }
  const layer = document.createElement('div')
  layer.className = 'seat-drag-layer'
  layer.setAttribute('aria-hidden', 'true')
  const indicators = slots.map(() => document.createElement('span'))
  const ghost = document.createElement('strong')
  layer.append(...indicators, ghost)
  let drag: Drag | undefined
  const at = new Vector3()

  function clear() {
    if (drag && host.hasPointerCapture(drag.id)) host.releasePointerCapture(drag.id)
    drag = undefined
    layer.remove()
    delete host.dataset.moving
  }
  function destination(e: PointerEvent, source: number) {
    const box = canvas.getBoundingClientRect()
    const x = e.clientX - box.left, y = e.clientY - box.top
    let best = -1
    let distance = Infinity
    slots.forEach((slot, i) => {
      at.set(slot.x, 0.9, slot.z - 0.32).project(camera)
      const left = box.width * (1 + at.x) / 2
      const top = box.height * (1 - at.y) / 2
      indicators[i].style.transform = 'translate(' + left + 'px,' + top + 'px) translate(-50%, -50%)'
      const d = Math.hypot(left - x, top - y)
      if (at.z <= 1 && d < distance) {
        best = i
        distance = d
      }
    })
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')
    if (over && host.contains(over)) best = Number(over.dataset.slot)
    else {
      const target = hit(e)
      if (target.startsWith('desk-')) best = Number(target.slice(5))
      else if (target || distance > Math.min(box.width, box.height * 1.55) * 0.08) best = -1
    }
    if (x < 0 || x > box.width || y < 0 || y > box.height) best = -1
    indicators.forEach((el, i) => {
      el.className = i === best ? 'landing' : ''
      el.textContent = i === source ? '↗' : host.querySelector('[data-anchor="desk-' + i + '"]') ? '⇄' : '+'
    })
    ghost.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%, -155%)'
    ghost.textContent = drag?.label.querySelector('strong')?.textContent ?? ''
    return best
  }

  host.addEventListener('pointerdown', e => {
    if (drag) { clear(); return }
    if (!enabled() || e.button !== 0 || !e.isPrimary) return
    const target = e.target as HTMLElement
    const key = target.closest<HTMLElement>('[data-anchor]')?.dataset.anchor ?? (target === canvas ? hit(e) : '')
    if (!key.startsWith('desk-')) return
    const label = host.querySelector<HTMLElement>('[data-anchor="' + key + '"]')
    if (!label) return
    e.stopPropagation()
    host.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slot: Number(key.slice(5)), label, moving: false }
  }, capture)
  host.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return
    e.stopPropagation()
    if (!enabled() || !drag.label.isConnected) return clear()
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return
    if (!drag.moving) {
      drag.moving = true
      host.dataset.moving = 'true'
      host.append(layer)
    }
    destination(e, drag.slot)
  }, capture)
  host.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return
    e.stopPropagation()
    const { slot, moving, label } = drag
    const to = moving ? destination(e, slot) : -1
    clear()
    if (!enabled() || !label.isConnected || label.dataset.anchor !== 'desk-' + slot) return
    if (!moving) enter('desk-' + slot)
    else if (to >= 0 && to !== slot) move(slot, to)
  }, capture)
  host.addEventListener('pointercancel', clear, capture)
  host.addEventListener('lostpointercapture', clear, capture)
  window.addEventListener('blur', clear, { signal })
  window.addEventListener('keydown', e => {
    if (drag && e.key === 'Escape') { e.stopPropagation(); clear() }
  }, capture)
  signal.addEventListener('abort', clear, { once: true })
}
