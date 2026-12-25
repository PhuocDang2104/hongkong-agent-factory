import { Vector3, type PerspectiveCamera } from 'three'
import { slots } from './Bays'
import { RobotLift, type Reaction } from './RobotLift'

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
  layer.append(...indicators)
  let drag: Drag | undefined
  let carried: { label: HTMLElement; lift: RobotLift } | undefined
  let previousReaction: Reaction | undefined
  let changed = false
  const at = new Vector3()

  function clear() {
    if (drag?.moving) {
      carried?.lift.release(performance.now())
      changed = true
    }
    if (drag && host.hasPointerCapture(drag.id)) host.releasePointerCapture(drag.id)
    drag = undefined
    layer.remove()
    delete host.dataset.moving
  }
  function destination(e: PointerEvent, box: DOMRect) {
    const x = e.clientX - box.left, y = e.clientY - box.top
    let best = -1
    let distance = Infinity
    slots.forEach((slot, i) => {
      at.set(slot.x, 1.56, slot.z + 0.54).project(camera)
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
    indicators.forEach((el, i) => el.classList.toggle('landing', i === best))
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
    const box = canvas.getBoundingClientRect()
    if (!drag.moving) {
      drag.moving = true
      host.dataset.moving = 'true'
      host.dataset.lifting = 'true'
      const source = drag.slot
      indicators.forEach((el, i) => {
        el.textContent = i === source ? '↗' : host.querySelector('[data-anchor="desk-' + i + '"]') ? '⇄' : '+'
      })
      host.append(layer)
      const lift = new RobotLift(drag.x - box.left, drag.y - box.top, performance.now(), previousReaction)
      previousReaction = lift.reaction
      carried = { label: drag.label, lift }
    }
    carried?.lift.move(e.clientX - box.left, e.clientY - box.top)
    changed = true
    destination(e, box)
  }, capture)
  host.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return
    e.stopPropagation()
    const { slot, moving, label } = drag
    const to = moving ? destination(e, canvas.getBoundingClientRect()) : -1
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
  signal.addEventListener('abort', () => {
    clear()
    delete host.dataset.lifting
  }, { once: true })
  return {
    needsFrame(motion: boolean) { return changed || (motion && !!carried) },
    frame(now: number, motion: boolean, width: number, height: number) {
      changed = false
      if (!carried) return
      const pose = carried.lift.sample(now, motion, width, height)
      if (!pose || !enabled() || !carried.label.isConnected) {
        if (drag?.moving) clear()
        carried = undefined
        delete host.dataset.lifting
        return
      }
      if (drag?.moving) {
        // Fade the desk markers behind the airborne robot without changing drop targets.
        layer.style.setProperty('--grip-x', Math.round(pose.x) + 'px')
        layer.style.setProperty('--grip-y', Math.round(pose.y) + 'px')
        layer.style.setProperty('--grip-unit', pose.unit + 'px')
      }
      // The label follows the agent's identity through moves, swaps and cancelled drops.
      return { ...pose, slot: Number(carried.label.dataset.slot) }
    },
  }
}
