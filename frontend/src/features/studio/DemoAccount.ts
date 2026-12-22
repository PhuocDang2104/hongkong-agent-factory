import { showFactoryLoader } from './factoryLoader'
import { employee, sessionKey as session } from './employee'
import { privateWorkspace } from './deployment'

// The public office is a simulation. This marker only changes the demo navigation.
export const demo = { username: privateWorkspace ? 'builder' : employee, password: 'vnpt-demo' }
const demoErrors = {
  invalid: {
    en: 'Use the sample account. Select Restore demo to refill both fields.',
    vi: 'Chọn “Điền lại tài khoản demo” rồi đăng nhập bằng thông tin có sẵn.',
  },
  storage: {
    en: 'This tab blocks storage. Open the guest workspace instead.',
    vi: 'Trình duyệt đang chặn lưu phiên đăng nhập. Bạn có thể vào Factory với tư cách khách.',
  },
}
export function clearDemo() {
  try { sessionStorage.removeItem(session) } catch { /* Guest access does not need storage. */ }
}
export function signedIn() {
  try { return sessionStorage.getItem(session) === demo.username }
  catch { return false }
}
type DemoError = { en: string, vi: string, field?: 'username' | 'password' }
export function enterDemo(user: string, password: string): DemoError | undefined {
  if (user.trim().toLowerCase() !== demo.username)
    return { ...demoErrors.invalid, field: 'username' }
  if (password !== demo.password)
    return { ...demoErrors.invalid, field: 'password' }
  try { sessionStorage.setItem(session, demo.username) }
  catch { return demoErrors.storage }
  showFactoryLoader()
  location.assign(document.documentElement.lang === 'vi' ? '/?view=building&lang=vi' : '/?view=building')
}
export function endDemo() {
  try { clearDemo() }
  finally { location.replace(document.documentElement.lang === 'vi' ? '/?lang=vi' : '/') }
}
