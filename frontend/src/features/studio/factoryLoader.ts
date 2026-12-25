import mark from '../../../landing-kit/landing/assets/mark.svg?inline'
import './factory-loader.css'

// Login and the workspace are separate documents. Keep the splash outside React
// so it can cover navigation, the Office import and the first WebGL frame.
let current: HTMLDialogElement | undefined
let revealAt = 0
const minimumDuration = 1500

export function showFactoryLoader(language = document.documentElement.lang, startedAt = performance.now()) {
  if (current?.open) return
  revealAt = startedAt + minimumDuration
  const vi = language === 'vi'
  const panel = document.createElement('dialog')
  panel.className = 'factory-loader'
  panel.lang = vi ? 'vi' : 'en'
  const label = vi ? 'Đang mở Factory' : 'Opening Factory'
  panel.setAttribute('aria-label', label)
  try {
    panel.classList.toggle('night', localStorage.getItem('atomix.theme') === 'dark')
    panel.classList.toggle('still', localStorage.getItem('atomix.motion') === 'false')
  } catch { /* The guest view works without storage. */ }
  panel.innerHTML = `
    <div class="factory-arrival">
      <div class="factory-brand"><img width="60" height="60" alt=""><strong>ATOMS</strong></div>
      <div class="factory-meter" role="progressbar" aria-valuenow="12"><div class="factory-fill"></div></div>
      <span role="status"></span>
      <a class="factory-alternative" hidden></a>
    </div>`
  panel.querySelector('img')!.src = mark
  panel.querySelector('[role=progressbar]')!.setAttribute('aria-label', label)
  panel.querySelector('[role=status]')!.textContent = label + '…'
  const alternative = panel.querySelector('a')!
  alternative.href = vi ? '/?view=canvas&lang=vi' : '/?view=canvas'
  alternative.textContent = vi ? 'Mở Canvas' : 'Open Canvas'
  const slow = window.setTimeout(() => { alternative.hidden = false }, 10000)
  function remove() {
    clearTimeout(slow)
    window.removeEventListener('pagehide', remove)
    panel.remove()
    if (current === panel) current = undefined
  }
  // A login page restored by Back must be interactive again.
  window.addEventListener('pagehide', remove)
  panel.addEventListener('close', remove, { once: true })
  document.body.append(panel)
  current = panel
  panel.showModal()
}

export function guestNavigation(event: MouseEvent) {
  if (!event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)
    showFactoryLoader()
}

// Spread fast downloads over the splash, then follow slower asset completions.
function advance(panel: HTMLDialogElement, progress: number) {
  const remaining = Math.max(0, revealAt - performance.now())
  panel.style.setProperty('--fill-time', Math.max(progress === 1 ? 140 : 420, remaining) + 'ms')
  panel.style.setProperty('--loaded', String(progress))
  panel.querySelector('[role=progressbar]')!.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
  return remaining
}

export function reportFactoryAssets(loaded: number, total: number) {
  if (!current) return
  const vi = current.lang === 'vi'
  const status = current.querySelector('[role=status]')!
  if (loaded === 1) status.textContent = vi ? 'Đang tải mô hình 3D…' : 'Loading 3D assets…'
  if (loaded === total) status.textContent = vi ? 'Đang dựng cảnh 3D…' : 'Rendering the 3D scene…'
  // Navigation takes the first stretch. Reserve the end for the first WebGL frame.
  advance(current, 0.12 + 0.74 * (loaded / total))
}

export function dismissFactoryLoader() {
  current?.close()
}

export async function paintFactoryProgress() {
  if (!current?.open) return
  // Commit the progress animation before synchronous WebGL setup occupies the main thread.
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

export async function finishFactoryLoading() {
  const panel = current
  if (!panel?.open) return
  const delay = advance(panel, 1)
  const still = panel.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches
  const exit = panel.animate([{ opacity: 1 }, { opacity: 0 }], {
    delay,
    duration: still ? 0 : 240, easing: 'ease-out', fill: 'forwards',
  })
  await exit.finished
  panel.close()
}
