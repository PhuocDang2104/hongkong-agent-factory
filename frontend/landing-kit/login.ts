import { signIn } from '../src/features/studio/shared'
import { staff } from '../src/features/studio/employee'
import { demo, enterDemo } from '../src/features/studio/DemoAccount'
import { setupGoogle, type Notice } from './google'

export function setupLogin() {
  const form = document.querySelector<HTMLFormElement>('#sign-in')!
  const username = form.querySelector<HTMLInputElement>('#username')!
  const password = form.querySelector<HTMLInputElement>('#password')!
  const reveal = form.querySelector<HTMLButtonElement>('#reveal')!
  const alert = form.querySelector<HTMLElement>('#sign-error')!
  const home = document.querySelector<HTMLAnchorElement>('.home-link')!
  const languages = document.querySelector<HTMLElement>('.languages')!
  const choices = languages.querySelectorAll<HTMLButtonElement>('[data-lang]')
  const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-vi]'),
    element => ({ element, en: element.textContent, vi: element.dataset.vi! }))
  let language: 'en' | 'vi' = 'en'
  let error: ReturnType<typeof enterDemo>
  let drawGoogle = () => {}

  // Backtests can prefill another synthetic account. Sign-in still validates both fields.
  const requested = new URLSearchParams(location.search).get('role')
  const account = requested === 'atm' || requested === 'compliance' ? staff[requested].username : demo.username

  function showPassword(show: boolean) {
    const vi = language === 'vi'
    password.type = show ? 'text' : 'password'
    reveal.setAttribute('aria-pressed', String(show))
    reveal.setAttribute('aria-label', show
      ? (vi ? 'Ẩn mật khẩu' : 'Hide password')
      : (vi ? 'Hiện mật khẩu' : 'Show password'))
  }

  function setLanguage(value: string | null) {
    const vi = value === 'vi'
    language = vi ? 'vi' : 'en'
    document.documentElement.lang = language
    try { sessionStorage.setItem('atoms.language', language) } catch { /* The URL also carries the language. */ }
    document.title = vi ? 'Đăng nhập · ATOMS' : 'Sign in · ATOMS'
    for (const label of labels) label.element.textContent = label[language]
    for (const button of choices)
      button.setAttribute('aria-pressed', String(button.dataset.lang === language))
    languages.setAttribute('aria-label', vi ? 'Ngôn ngữ' : 'Language')
    home.setAttribute('aria-label', vi ? 'Trang chủ ATOMS' : 'ATOMS home')
    home.href = vi ? '/?lang=vi' : '/'
    showPassword(password.type === 'text')
    if (error) alert.textContent = error[language]
    drawGoogle()
  }

  function clearError() {
    error = undefined
    alert.hidden = true
    for (const field of [username, password]) {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }
  }

  function report(notice?: Notice) {
    clearError()
    if (!notice) return
    error = notice
    alert.hidden = false
    alert.textContent = notice[language]
  }

  username.defaultValue = account
  password.defaultValue = demo.password
  setLanguage(new URLSearchParams(location.search).get('lang'))
  for (const button of choices) button.addEventListener('click', () => {
    setLanguage(button.dataset.lang!)
    const url = new URL(location.href)
    url.searchParams.set('lang',language)
    history.replaceState(history.state, '', url)
  })
  drawGoogle = setupGoogle(form, () => language, report)
  reveal.addEventListener('click', () => showPassword(password.type !== 'text'))
  form.querySelector('#restore')!.addEventListener('click', () => {
    username.value = username.defaultValue
    password.value = demo.password
    clearError()
    showPassword(false)
    form.querySelector<HTMLButtonElement>('[type="submit"]')!.focus({ preventScroll: true })
  })
  form.addEventListener('input', clearError)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!
    if (submit.disabled) return
    const user = username.value, key = password.value
    submit.disabled = true
    try {
      // The standalone preview has only local fixtures. enterDemo validates the demo credentials.
      if (import.meta.env.MODE === 'standalone' || await signIn(user, key)) error = enterDemo(user, key)
      else error = {en:'Incorrect details. Select Restore demo.', vi:'Sai thông tin. Chọn “Điền lại tài khoản demo”.', field:'password'}
    } catch {
      error = {en:'Cannot reach Studio. Please try again.', vi:'Không kết nối được Studio. Vui lòng thử lại.'}
    } finally { submit.disabled = false }
    if (!error) return
    alert.hidden = false
    alert.textContent = error[language]
    if (error.field) {
      const field = error.field === 'password' ? password : username
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', 'sign-error')
      field.focus()
    }
  })
}
