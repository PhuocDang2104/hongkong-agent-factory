import { openFactory } from '../src/features/studio/DemoAccount'
import { googleChallenge, googleSignIn } from '../src/features/studio/shared'

type GoogleId = {
  initialize(config: { client_id: string; nonce: string; callback(result: { credential: string }): void }): void
  renderButton(container: HTMLElement, options: {
    type: 'standard'; theme: 'outline'; size: 'medium'; shape: 'pill'; text: 'signin_with'
    logo_alignment: 'left'; width: number; locale: string
  }): void
}
const failed = 'Google sign-in did not finish. Try again or use the demo account.'
const availabilityText = { loading: 'Loading…', off: 'Coming soon', offline: 'Unavailable' }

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

// Once Google is available its button replaces the non-interactive placeholder in the form.
export function setupGoogle(form: HTMLFormElement, report: (notice?: string) => void) {
  const placeholder = form.querySelector<HTMLButtonElement>('#google-placeholder')!
  const availability = form.querySelector<HTMLElement>('#google-availability')!
  const slot = form.querySelector<HTMLElement>('#google-button')!
  const privacy = form.querySelector<HTMLElement>('#google-privacy')!
  let id: GoogleId | undefined
  let drawn = 0
  let state: keyof typeof availabilityText | 'ready' = 'loading'

  function draw() {
    availability.textContent = state === 'ready' ? '' : availabilityText[state]
    if (state !== 'ready' || !id) return
    // Google fixes the size of the button when it is rendered.
    const width = Math.min(400, slot.clientWidth)
    if (!width || width === drawn) return
    drawn = width
    slot.replaceChildren()
    // The large button can replace the left logo with an account avatar for returning users.
    try {
      id.renderButton(slot, {
        type: 'standard', theme: 'outline', size: 'medium', shape: 'pill', text: 'signin_with',
        logo_alignment: 'left', width, locale: 'en',
      })
    } catch {
      show('offline')
    }
  }

  function show(next: typeof state) {
    state = next
    slot.hidden = privacy.hidden = next !== 'ready'
    placeholder.hidden = next === 'ready'
    draw()
  }

  async function connect() {
    show('loading')
    const challenge = await googleChallenge()
    if (!challenge) return show('off')
    id ??= await loadLibrary()
    id.initialize({ client_id: challenge.clientId, nonce: challenge.nonce, callback: finish })
    drawn = 0
    show('ready')
  }

  async function finish({ credential }: { credential: string }) {
    if (state !== 'ready') return
    report()
    show('loading')
    try {
      const { username, name } = await googleSignIn(credential)
      const blocked = openFactory(username, name)
      if (!blocked) return
      report(blocked.message)
    } catch {
      report(failed)
    }
    // Each attempt needs a fresh challenge.
    await connect().catch(() => show('offline'))
  }

  let pending = 0
  new ResizeObserver(() => {
    window.clearTimeout(pending)
    pending = window.setTimeout(draw, 150)
  }).observe(slot)
  connect().catch(() => show('offline'))
}
