import { showFactoryLoader } from './factoryLoader'
import { employee, googleKey, roleFor, sessionKey as session } from './employee'
import { account } from './shared'
import { privateWorkspace } from './deployment'

// The public office is a simulation. This marker only changes the demo navigation.
export const demo = { username: privateWorkspace ? 'builder' : employee, password: 'vnpt-demo' }
export function arrivalLink(vi: boolean) {
  const path = privateWorkspace ? '/?view=building' : '/?view=agents&intro=1'
  return vi ? path + '&lang=vi' : path
}
const demoErrors = {
  invalid: {
    en: 'Incorrect details. Select Restore demo.',
    vi: 'Sai thông tin. Chọn “Điền lại tài khoản demo”.',
  },
  storage: {
    en: 'Allow site data in your browser, then try again.',
    vi: 'Hãy cho phép trình duyệt lưu dữ liệu trang web rồi thử lại.',
  },
}
export function clearDemo() {
  try {
    sessionStorage.removeItem(session)
    sessionStorage.removeItem(googleKey)
  } catch { /* Guest access does not need storage. */ }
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
  showFactoryLoader()
  location.assign(arrivalLink(document.documentElement.lang === 'vi'))
}
export async function endDemo() {
  const vi = document.documentElement.lang === 'vi'
  try {
    if (account && !await account.logout()) throw Error()
  } catch {
    window.alert(vi ? 'Chưa thể đăng xuất. Kiểm tra kết nối và thử lại.' : 'Could not sign out. Check your connection and retry.')
    return
  }
  clearDemo()
  location.replace(vi ? '/?lang=vi' : '/')
}
