import { staff, roles, type StaffRole } from '../src/features/studio/employee'
import { privateWorkspace } from '../src/features/studio/deployment'
import { clearDemo, demo, enterDemo } from '../src/features/studio/DemoAccount'
import { guestNavigation } from '../src/features/studio/factoryLoader'

export function setupLogin() {
  const form = document.querySelector<HTMLFormElement>('#sign-in')!
  const username = form.querySelector<HTMLInputElement>('#username')!
  const password = form.querySelector<HTMLInputElement>('#password')!
  const reveal = form.querySelector<HTMLButtonElement>('#reveal')!
  const alert = form.querySelector<HTMLElement>('#sign-error')!
  const home = document.querySelector<HTMLAnchorElement>('.home-link')!
  const guest = document.querySelector<HTMLAnchorElement>('.guest-action')!
  const languages = document.querySelector<HTMLElement>('.languages')!
  const choices = languages.querySelectorAll<HTMLButtonElement>('[data-lang]')
  const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-vi]'),
    element => ({ element, en: element.textContent, vi: element.dataset.vi! }))
  let language: 'en' | 'vi' = 'en'
  let error: ReturnType<typeof enterDemo>

  const roleField = form.querySelector<HTMLElement>('#role-field')!
  const select = form.querySelector<HTMLSelectElement>('#staff-role')!
  const avatar = form.querySelector<HTMLElement>('#staff-avatar')!
  const title = form.querySelector<HTMLElement>('#staff-title')!
  const name = form.querySelector<HTMLElement>('#staff-name')!
  const requested = new URLSearchParams(location.search).get('role')
  const selectedRole = () => staff[select.value as StaffRole] ?? staff.procurement
  const richPicker = CSS.supports('appearance', 'base-select') && CSS.supports('selector(::picker(select))')

  function makeOption(key: StaffRole) {
    const person = staff[key]
    const option = new Option(person.en, key, requested === key, requested === key)
    if (richPicker) {
      const badge = document.createElement('span')
      badge.className = 'role-badge'
      badge.textContent = person.initials
      badge.setAttribute('aria-hidden', 'true')
      const details = document.createElement('span')
      details.className = 'staff-details'
      const job = document.createElement('span')
      job.className = 'role-title'
      const holder = document.createElement('span')
      holder.className = 'role-name'
      holder.textContent = person.name
      details.append(job, holder)
      option.replaceChildren(badge, details)
    }
    return option
  }

  function showRole() {
    if (privateWorkspace) return
    for (const choice of select.options) {
      const job = choice.querySelector('.role-title') ?? choice
      job.textContent = staff[choice.value as StaffRole][language]
    }
    const role = selectedRole()
    roleField.dataset.role = select.value
    avatar.textContent = role.initials
    title.textContent = role[language]
    name.textContent = role.name
  }
  if (!privateWorkspace) {
    for (const role of roles) select.add(makeOption(role))
    roleField.hidden = false
    if (requested && Object.hasOwn(staff, requested)) select.value = requested
    select.addEventListener('change', () => {
      showRole()
      username.defaultValue = username.value = selectedRole().username
      password.value = demo.password
      clearError()
    })
  }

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
    try { sessionStorage.setItem('atoms.language', language) } catch { /* Guest browsing without storage. */ }
    document.title = vi ? 'Đăng nhập · ATOMS' : 'Sign in · ATOMS'
    for (const label of labels) label.element.textContent = label[language]
    for (const button of choices)
      button.setAttribute('aria-pressed', String(button.dataset.lang === language))
    languages.setAttribute('aria-label', vi ? 'Ngôn ngữ' : 'Language')
    home.setAttribute('aria-label', vi ? 'Trang chủ ATOMS' : 'ATOMS home')
    home.href = vi ? '/?lang=vi' : '/'
    guest.href = vi ? '/?view=building&lang=vi' : '/?view=building'
    showRole()
    showPassword(password.type === 'text')
    if (error) alert.textContent = error[language]
  }

  function clearError() {
    error = undefined
    alert.hidden = true
    for (const field of [username, password]) {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }
  }

  username.defaultValue = privateWorkspace ? demo.username : selectedRole().username
  password.defaultValue = demo.password
  guest.addEventListener('click', event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) clearDemo()
    guestNavigation(event)
  })
  setLanguage(new URLSearchParams(location.search).get('lang'))
  for (const button of choices) button.addEventListener('click', () => {
    setLanguage(button.dataset.lang!)
    const url = new URL(location.href)
    url.searchParams.set('lang',language)
    if (!privateWorkspace) url.searchParams.set('role', select.value)
    history.replaceState(history.state, '', url)
  })
  reveal.addEventListener('click', () => showPassword(password.type !== 'text'))
  form.querySelector('#restore')!.addEventListener('click', () => {
    username.value = username.defaultValue
    password.value = demo.password
    clearError()
    showPassword(false)
    form.querySelector<HTMLButtonElement>('[type="submit"]')!.focus({ preventScroll: true })
  })
  form.addEventListener('input', clearError)
  form.addEventListener('submit', event => {
    event.preventDefault()
    error = enterDemo(username.value, password.value)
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
