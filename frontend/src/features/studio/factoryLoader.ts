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
  panel.setAttribute('aria-label', vi ? 'Đang mở Factory' : 'Opening Factory')
  try {
    panel.classList.toggle('night', localStorage.getItem('atomix.theme') === 'dark')
    panel.classList.toggle('still', localStorage.getItem('atomix.motion') === 'false')
  } catch { /* The guest view works without storage. */ }
  panel.innerHTML = `
    <div class="factory-arrival">
      <svg class="factory-orbits" aria-hidden="true" viewBox="-76 -76 152 152" fill="none">
        <defs>
          <radialGradient id="factory-core" cx=".34" cy=".23" r=".8">
            <stop stop-color="#e0f7ff"/><stop offset=".26" stop-color="#72bcff"/>
            <stop offset=".66" stop-color="#2867ff"/><stop offset="1" stop-color="#103bc5"/>
          </radialGradient>
          <ellipse id="factory-ring" rx="68" ry="24" pathLength="100"/>
        </defs>
        <g transform="rotate(45)">
          <use href="#factory-ring" class="orbit-track"/>
          <use href="#factory-ring" class="orbit-comet"/>
        </g>
        <g transform="rotate(-45)">
          <use href="#factory-ring" class="orbit-track"/>
          <use href="#factory-ring" class="orbit-comet reverse"/>
        </g>
        <circle r="11" fill="url(#factory-core)"/>
      </svg>
      <strong>ATOMS</strong>
      <div class="factory-meter" aria-hidden="true"><div class="factory-fill"></div></div>
      <span role="status"></span>
      <a class="factory-alternative" hidden></a>
    </div>`
  panel.querySelector('[role=status]')!.textContent = vi ? 'Đang mở Factory…' : 'Opening Factory…'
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
