import '@fontsource/google-sans/500.css'
import { signIn } from '../src/features/studio/shared'
import { staff } from '../src/features/studio/employee'
import { arrivalLink, demo, demoErrors, enterDemo } from '../src/features/studio/DemoAccount'
import { setupGoogle } from './google'
export { default as loginMarkup } from './login.html?raw'

export function setupLogin() {
  const form = document.querySelector<HTMLFormElement>('#sign-in')!
  const username = form.querySelector<HTMLInputElement>('#username')!
  const password = form.querySelector<HTMLInputElement>('#password')!
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!
  const reveal = form.querySelector<HTMLButtonElement>('#reveal')!
  const alert = form.querySelector<HTMLElement>('#sign-error')!
  // Backtests can prefill another synthetic account. Sign-in still validates both fields.
  const requested = new URLSearchParams(location.search).get('role')
  const account = requested === 'atm' || requested === 'compliance' ? staff[requested].username : demo.username

  function showPassword(show: boolean) {
    password.type = show ? 'text' : 'password'
    reveal.setAttribute('aria-pressed', String(show))
    reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
  }

  function clearError() {
    alert.hidden = true
    for (const field of [username, password]) {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }
  }

  function report(notice?: string) {
    clearError()
    if (!notice) return
    alert.hidden = false
    alert.textContent = notice
  }

  username.defaultValue = account
  password.defaultValue = demo.password
  // Warm only the next screen's assets. Neither request gates sign-in.
  if (arrivalLink().includes('view=mirror-setup'))
    void import('../src/features/studio/mirror/Setup').catch(() => {})
  else
    void document.fonts.load('400 50px "ATOMS Grotesk"', 'ATOMS').catch(() => {})
  setupGoogle(form, report)
  reveal.addEventListener('click', () => showPassword(password.type !== 'text'))
  form.addEventListener('input', clearError)
  function resetSubmit() {
    submit.disabled = false
    submit.removeAttribute('aria-busy')
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) resetSubmit()
  })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submit.disabled) return
    const user = username.value, key = password.value
    let error: ReturnType<typeof enterDemo>
    clearError()
    submit.disabled = true
    submit.setAttribute('aria-busy', 'true')
    try {
      // The standalone preview has only local fixtures. enterDemo validates the demo credentials.
      if (import.meta.env.MODE === 'standalone' || await signIn(user, key)) error = enterDemo(user, key)
      else error = { ...demoErrors.invalid, field: 'password' }
    } catch {
      error = { message: 'Cannot reach Studio. Please try again.' }
    }
    if (!error) return
    resetSubmit()
    alert.hidden = false
    alert.textContent = error.message
    if (error.field) {
      const field = error.field === 'password' ? password : username
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', 'sign-error')
      field.focus()
    }
  })
}
