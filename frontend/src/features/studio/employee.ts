import { privateWorkspace } from './deployment'

// Tab selection partitions local demo data. Nothing in the demo grants bank access.
export const staff = {
  procurement: { id: 'IT-042', username: 'an.tm@acb.example', name: 'Trần Minh An', initials: 'MA',
    vi: 'Mua sắm IT', en: 'Infrastructure procurement' },
  atm: { id: 'ATM-021', username: 'linh.nn@acb.example', name: 'Nguyễn Ngọc Linh', initials: 'NL',
    vi: 'Vận hành ATM', en: 'ATM operations' },
  compliance: { id: 'CMP-008', username: 'vy.lt@acb.example', name: 'Lê Thanh Vy', initials: 'TV',
    vi: 'Giám sát tuân thủ', en: 'Compliance monitoring' },
}
export type StaffRole = keyof typeof staff
export const roles = Object.keys(staff) as StaffRole[]
export const employee = staff.procurement.username
export const roleFor = (user: string | null) => roles.find(role => !privateWorkspace && staff[role].username === user)
export const sessionKey = 'atomix.demo.session'
// Name from a Google sign-in. It lives in this tab and never selects a role or grants access.
export const googleKey = 'atoms.google.name'
export function googleName() {
  try { return sessionStorage.getItem(googleKey) || undefined }
  catch { return undefined }
}
export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(-2).map(word => Array.from(word)[0]).join('').toUpperCase()
export function employeeSession() {
  try { return roleFor(sessionStorage.getItem(sessionKey)) }
  catch { return undefined }
}
export function scoped(key: string) {
  const role = employeeSession()
  return !role ? key : role === 'procurement' ? 'acb.' + key : 'acb.' + role + '.' + key
}
