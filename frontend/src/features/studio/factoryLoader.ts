import mark from '../../../landing-kit/landing/assets/mark.svg'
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
  } catch { /* The guest view works without storage. */ }
  panel.innerHTML = `
    <div class="factory-arrival">
      <div class="factory-brand"><img width="60" height="60" alt=""><strong>ATOMS</strong></div>
      <span aria-hidden="true">${label}…</span>
      <div class="factory-announcements">
        <div role="progressbar" aria-valuenow="12" aria-label="${label}"></div>
        <span role="status">${label}…</span>
      </div>
      <a class="factory-alternative" hidden></a>
    </div>`
  panel.querySelector('img')!.src = mark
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

// Keep progress available to assistive technology without moving the visible mark or caption.
function advance(panel: HTMLDialogElement, progress: number) {
  panel.querySelector('[role=progressbar]')!.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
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
  // Let the browser paint the splash before synchronous WebGL setup occupies the main thread.
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

export async function finishFactoryLoading() {
  const panel = current
  if (!panel?.open) return
  advance(panel, 1)
  const delay = revealAt - performance.now()
  if (delay > 0) await new Promise<void>(resolve => window.setTimeout(resolve, delay))
  if (panel.open) panel.close()
}
