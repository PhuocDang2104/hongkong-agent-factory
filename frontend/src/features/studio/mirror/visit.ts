// First visits to Factory on desktop Chrome start with the Mirror guide. It is shown until the
// person skips it or starts a session, and never where the extension cannot be installed.
const key = 'atoms.mirror.setup'

export function desktopChrome(agent = navigator.userAgent) {
  return /Chrome\/\d/.test(agent) && !/Edg|OPR|Android|Mobile|coc_coc|SamsungBrowser/i.test(agent)
}
export function mirrorWelcome() {
  try { return desktopChrome() && localStorage.getItem(key) === null }
  catch { return false }
}
export function finishWelcome() {
  try { localStorage.setItem(key, 'done') } catch { /* The guide can also be skipped next time. */ }
}
