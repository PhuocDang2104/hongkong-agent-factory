import { showFactoryLoader } from './factoryLoader'
import { employee, forgetSession, googleKey, rememberSession, roleFor, sessionKey as session } from './employee'
import { account } from './shared'
import { privateWorkspace } from './deployment'
import { factoryEntry } from './mirror/visit'

// The public office is a simulation. This marker only changes the demo navigation.
export const demo = { username: privateWorkspace ? 'builder' : employee, password: 'atoms-demo' }
export function arrivalLink() {
  const next = new URLSearchParams(location.search).get('next')
  if (!privateWorkspace && (next === 'mirror' || next === 'mirror-sample')) {
    return '/?view=mirror' + (next === 'mirror-sample' ? '&sample=1' : '')
  }
  return privateWorkspace ? '/?view=building' : factoryEntry()
}
export const demoErrors = {
  invalid: { message: 'Incorrect username or password.' },
  storage: { message: 'Allow site data in your browser, then try again.' },
}
export function signedIn() {
  try { return privateWorkspace ? sessionStorage.getItem(session) === demo.username : !!roleFor(sessionStorage.getItem(session)) }
  catch { return false }
}
type DemoError = { message: string, field?: 'username' | 'password' }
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
  const destination = arrivalLink()
  // Public sign-in keeps its busy button until navigation commits. Only the
  // destination starts the progress bar so it cannot rewind between documents.
  if (privateWorkspace) showFactoryLoader()
  location.assign(destination)
}
export async function endDemo() {
  try {
    if (account && !await account.logout()) throw Error()
  } catch {
    window.alert('Could not sign out. Check your connection and retry.')
    return
  }
  forgetSession()
  location.replace('/')
}
