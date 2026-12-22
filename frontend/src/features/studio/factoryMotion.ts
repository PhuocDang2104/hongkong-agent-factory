import { useLayoutEffect, useState, type MouseEvent, type RefObject } from 'react'

// Let CSS decide whether to animate. With reduced motion there is nothing to wait for.
function leave(node: HTMLElement, finish: () => void) {
  node.dataset.leaving = ''
  node.inert = true
  const exits = node.getAnimations().filter(a =>
    a instanceof CSSAnimation && a.animationName.startsWith('factory-exit'),
  )
  let cancelled = false
  if (!exits.length) finish()
  else Promise.allSettled(exits.map(a => a.finished)).then(() => {
    if (!cancelled && node.isConnected) finish()
  })
  return () => {
    cancelled = true
    delete node.dataset.leaving
    node.inert = false
  }
}

// Keep only the outgoing UI mounted. Reopening it cancels the pending unmount.
export function usePresence<T>(value: T, ref: RefObject<HTMLElement | null>, selector?: string) {
  const [shown, setShown] = useState(value)
  useLayoutEffect(() => {
    if (value === shown) return
    const node = selector ? ref.current?.querySelector<HTMLElement>(selector) : ref.current
    if (!value && node) return leave(node, () => setShown(value))
    setShown(value)
  }, [value, shown, ref, selector])
  return value || shown
}

export function dismissDialog(panel: HTMLDialogElement | null, dismiss: () => void) {
  if (!panel?.open || panel.hasAttribute('data-leaving')) return
  leave(panel, dismiss)
}

// A quick tap or keyboard activation can start and finish between two paints.
export function pressFeedback(event: MouseEvent<HTMLElement>) {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLElement>('button:enabled, summary')
  if (!button || button.closest('.still, .world, [draggable="true"], [aria-disabled="true"]') ||
    matchMedia('(prefers-reduced-motion: reduce)').matches) return
  button.animate([{ scale: 'var(--press-scale, .965)' }, { scale: 1 }], {
    duration: 190, easing: 'cubic-bezier(.2,.8,.25,1)',
  })
}
