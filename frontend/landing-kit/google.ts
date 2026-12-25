import { openFactory } from '../src/features/studio/DemoAccount'
import { googleChallenge, googleSignIn } from '../src/features/studio/shared'

type GoogleId = {
  initialize(config: { client_id: string; nonce: string; callback(result: { credential: string }): void }): void
  renderButton(container: HTMLElement, options: {
    type: 'standard'; theme: 'outline'; size: 'large'; shape: 'pill'; text: 'signin_with'
    logo_alignment: 'left'; width: number; locale: string
  }): void
}
type Language = 'en' | 'vi'
export type Notice = Record<Language, string>

const failed = {
  en: 'Google sign-in did not finish. Try again or use the demo account.',
  vi: 'Chưa đăng nhập được bằng Google. Thử lại hoặc dùng tài khoản demo.',
}
const offline = { en: 'Unavailable', vi: 'Chưa kết nối được' }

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

// Google draws its own button and requires it. Until that button is ready, or where the
// server does not offer Google, the disabled placeholder in the page stays in place.
export function setupGoogle(form: HTMLFormElement, language: () => Language, report: (notice?: Notice) => void) {
  const placeholder = form.querySelector<HTMLButtonElement>('#google-placeholder')!
  const availability = form.querySelector<HTMLElement>('#google-availability')!
  const slot = form.querySelector<HTMLElement>('#google-button')!
  const privacy = form.querySelector<HTMLElement>('#google-privacy')!
  let id: GoogleId | undefined
  let drawn = ''
  let state: 'off' | 'ready' | 'offline' = 'off'

  function draw() {
    if (state === 'offline') availability.textContent = offline[language()]
    if (state !== 'ready' || !id) return
    // Google fixes the size and language of the button when it is rendered.
    const width = Math.min(400, slot.clientWidth)
    const next = width + language()
    if (!width || next === drawn) return
    drawn = next
    slot.replaceChildren()
    id.renderButton(slot, {
      type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with',
      logo_alignment: 'left', width, locale: language(),
    })
  }

  function show(next: typeof state) {
    state = next
    slot.hidden = privacy.hidden = next !== 'ready'
    placeholder.hidden = next === 'ready'
    draw()
  }

  async function connect() {
    const challenge = await googleChallenge()
    if (!challenge) return false
    id ??= await loadLibrary()
    id.initialize({ client_id: challenge.clientId, nonce: challenge.nonce, callback: finish })
    drawn = ''
    show('ready')
    return true
  }

  async function finish({ credential }: { credential: string }) {
    report()
    slot.inert = true
    try {
      const { username, name } = await googleSignIn(credential)
      const blocked = openFactory(username, name)
      if (blocked) report(blocked)
      return
    } catch {
      report(failed)
      // Each attempt needs a fresh challenge.
      await connect().catch(() => show('offline'))
    } finally { slot.inert = false }
  }

  let pending = 0
  new ResizeObserver(() => {
    window.clearTimeout(pending)
    pending = window.setTimeout(draw, 150)
  }).observe(slot)
  connect().catch(() => show('offline'))
  return draw
}
