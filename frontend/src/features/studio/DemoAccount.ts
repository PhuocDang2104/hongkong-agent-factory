// The public office is a simulation. This marker only changes the demo navigation.
export const demo = { username: 'builder', password: 'atomix-demo' }
const session = 'atomix.demo.session'
export function signedIn() {
  try { return sessionStorage.getItem(session) === demo.username }
  catch { return false }
}
export function enterDemo(user: string, password: string) {
  if (user.trim().toLowerCase() !== demo.username || password !== demo.password)
    return 'Use the sample account. Select Restore demo to refill both fields.'
  try { sessionStorage.setItem(session, demo.username) }
  catch { return 'This tab blocks storage. Open the guest workspace instead.' }
  location.assign('/?view=building')
  return ''
}
export function endDemo() {
  try { sessionStorage.removeItem(session) }
  finally { location.replace('/') }
}
