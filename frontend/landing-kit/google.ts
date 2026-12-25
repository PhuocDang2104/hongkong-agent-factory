import { openFactory } from '../src/features/studio/DemoAccount'
import { googleChallenge, googleSignIn } from '../src/features/studio/shared'

type GoogleId = {
  initialize(config: { client_id: string; nonce: string; callback(result: { credential: string }): void }): void
  renderButton(container: HTMLElement, options: {
    type: 'standard'; theme: 'outline'; size: 'medium'; shape: 'pill'; text: 'signin_with'
    logo_alignment: 'left'; width: number; locale: string
  }): void
}
type Language = 'en' | 'vi'
export type Notice = Record<Language, string>

const failed = {
  en: 'Google sign-in did not finish. Try again or use the demo account.',
  vi: 'Chưa đăng nhập được bằng Google. Thử lại hoặc dùng tài khoản demo.',
}
const availabilityText = {
  loading: { en: 'Loading…', vi: 'Đang tải…' },
  off: { en: 'Coming soon', vi: 'Sắp có' },
  offline: { en: 'Unavailable', vi: 'Chưa kết nối' },
}

function loadLibrary() {
  return new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script')
    const timer = window.setTimeout(() => reject(Error('Google sign-in timed out')), 15000)
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onerror = () => reject(Error('Google sign-in is blocked'))
    script.onload = () => {
      window.clearTimeout(timer)
      const id = (window as Window & { google?: { accounts: { id: GoogleId } } }).google?.accounts.id
      if (id) resolve(id)
      else reject(Error('Google sign-in is missing'))
    }
    document.head.append(script)
  })
}

// The form opens a confirmation dialog. Only Google's own button starts authentication.
export function setupGoogle(form: HTMLFormElement, language: () => Language, report: (notice?: Notice) => void) {
  const start = form.querySelector<HTMLButtonElement>('#google-start')!
  const dialog = form.querySelector<HTMLDialogElement>('#google-confirm')!
  const availability = form.querySelector<HTMLElement>('#google-availability')!
  const slot = form.querySelector<HTMLElement>('#google-button')!
  const privacy = form.querySelector<HTMLElement>('#google-privacy')!
  let id: GoogleId | undefined
  let drawn = ''
  let state: keyof typeof availabilityText | 'ready' = 'loading'

  function draw() {
    availability.textContent = state === 'ready' ? '' : availabilityText[state][language()]
    if (state !== 'ready' || !id || !dialog.open) return
    // Google fixes the size and language of the button when it is rendered.
    const width = Math.min(400, slot.clientWidth)
    const next = width + language()
    if (!width || next === drawn) return
    drawn = next
    slot.replaceChildren()
    // The large button can replace the left logo with an account avatar for returning users.
    try {
      id.renderButton(slot, {
        type: 'standard', theme: 'outline', size: 'medium', shape: 'pill', text: 'signin_with',
        logo_alignment: 'left', width, locale: language(),
      })
    } catch {
      dialog.close()
      show('offline')
    }
  }

  function show(next: typeof state) {
    state = next
    start.disabled = next !== 'ready'
    availability.hidden = next === 'ready'
    privacy.hidden = next === 'off' || !id
    draw()
  }

  async function connect() {
    show('loading')
    const challenge = await googleChallenge()
    if (!challenge) return show('off')
    id ??= await loadLibrary()
    id.initialize({ client_id: challenge.clientId, nonce: challenge.nonce, callback: finish })
    drawn = ''
    show('ready')
  }

  async function finish({ credential }: { credential: string }) {
    if (state !== 'ready') return
    dialog.close()
    report()
    show('loading')
    try {
      const { username, name } = await googleSignIn(credential)
      const blocked = openFactory(username, name)
      if (!blocked) return
      report(blocked)
    } catch {
      report(failed)
    }
    // Each attempt needs a fresh challenge.
    await connect().catch(() => show('offline'))
  }

  start.addEventListener('click', () => {
    dialog.showModal()
    draw()
  })
  dialog.querySelector('#google-close')!.addEventListener('click', () => dialog.close())

  let pending = 0
  new ResizeObserver(() => {
    window.clearTimeout(pending)
    pending = window.setTimeout(draw, 150)
  }).observe(slot)
  connect().catch(() => show('offline'))
  return draw
}
