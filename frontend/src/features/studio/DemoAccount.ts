import { showFactoryLoader } from './factoryLoader'
import { employee, forgetSession, googleKey, rememberSession, roleFor, sessionKey as session } from './employee'
import { account } from './shared'
import { privateWorkspace } from './deployment'
import { mirrorWelcome } from './mirror/visit'

// The public office is a simulation. This marker only changes the demo navigation.
export const demo = { username: privateWorkspace ? 'builder' : employee, password: 'vnpt-demo' }
export function arrivalLink(vi: boolean) {
  const next = new URLSearchParams(location.search).get('next')
  if (!privateWorkspace && (next === 'mirror' || next === 'mirror-sample')) {
    return '/?view=mirror' + (next === 'mirror-sample' ? '&sample=1' : '') + (vi ? '&lang=vi' : '')
  }
  const path = privateWorkspace ? '/?view=building'
    : mirrorWelcome() ? '/?view=mirror-setup&welcome=1' : '/?view=agents&intro=1'
  return vi ? path + '&lang=vi' : path
}
export const demoErrors = {
  invalid: {
    en: 'Incorrect username or password.',
    vi: 'Sai tên đăng nhập hoặc mật khẩu.',
  },
  storage: {
    en: 'Allow site data in your browser, then try again.',
    vi: 'Hãy cho phép trình duyệt lưu dữ liệu trang web rồi thử lại.',
  },
}
export function signedIn() {
  try { return privateWorkspace ? sessionStorage.getItem(session) === demo.username : !!roleFor(sessionStorage.getItem(session)) }
  catch { return false }
}
type DemoError = { en: string, vi: string, field?: 'username' | 'password' }
export function enterDemo(user: string, password: string): DemoError | undefined {
  const username = user.trim().toLowerCase()
  if (privateWorkspace ? username !== demo.username : !roleFor(username))
    return { ...demoErrors.invalid, field: 'username' }
  if (password !== demo.password)
    return { ...demoErrors.invalid, field: 'password' }
  return openFactory(username)
}
export function openFactory(username: string, google?: string): DemoError | undefined {
  try {
    sessionStorage.setItem(session, username)
    if (google) sessionStorage.setItem(googleKey, google)
    else sessionStorage.removeItem(googleKey)
  } catch { return demoErrors.storage }
  rememberSession(username, google)
  const destination = arrivalLink(document.documentElement.lang === 'vi')
  // Public sign-in keeps its busy button until navigation commits. Only the
  // destination starts the progress bar so it cannot rewind between documents.
  if (privateWorkspace) showFactoryLoader()
  location.assign(destination)
}
export async function endDemo() {
  const vi = document.documentElement.lang === 'vi'
  try {
    if (account && !await account.logout()) throw Error()
  } catch {
    window.alert(vi ? 'Chưa thể đăng xuất. Kiểm tra kết nối và thử lại.' : 'Could not sign out. Check your connection and retry.')
    return
  }
  forgetSession()
  location.replace(vi ? '/?lang=vi' : '/')
}
