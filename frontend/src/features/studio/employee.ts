import { privateWorkspace } from './deployment'

// Tab selection partitions local demo data. Nothing in the demo grants bank access.
export const employee = 'an.tm@acb.example'
export const sessionKey = 'atomix.demo.session'
export function employeeSession() {
  try { return !privateWorkspace && sessionStorage.getItem(sessionKey) === employee }
  catch { return false }
}
export function scoped(key: string) {
  return employeeSession() ? 'acb.' + key : key
}
