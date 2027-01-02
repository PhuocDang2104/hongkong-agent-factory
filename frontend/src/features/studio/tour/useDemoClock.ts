import { useEffect, useRef, useState } from 'react'
import { preference } from '../preference'

// All motion in a lesson follows one visible-time clock. Switching tabs,
// pausing or unmounting can never advance a later lesson.
export function useDemoClock(duration: number, loop = false) {
  const [still] = useState(() => preference('motion') === 'false' || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const elapsed = useRef(still ? duration : 0)
  const [time, tick] = useState(elapsed.current)
  const [playing, play] = useState(!still)
  const done = time >= duration
  useEffect(() => {
    if (!playing) return
    let last = performance.now(), frame = 0
    function resetClock() { last = performance.now() }
    function update(now: number) {
      if (!document.hidden) elapsed.current += Math.max(0,now - last)
      last = now
      if (elapsed.current >= duration) {
        if (loop) elapsed.current %= duration
        else {
          tick(duration)
          play(false)
          return
        }
      }
      // Keep React updates out of the display's high-frequency refresh loop.
      tick(Math.floor(elapsed.current / 40) * 40)
      frame = requestAnimationFrame(update)
    }
    document.addEventListener('visibilitychange',resetClock)
    frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',resetClock)
    }
  }, [duration, loop, playing])
  function toggle() {
    if (done) {
      elapsed.current = 0
      tick(0)
    }
    play(!playing)
  }
  return { time, done, playing, toggle, still }
}
