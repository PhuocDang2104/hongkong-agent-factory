import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { employeeSession, forgetSession, googleKey, googleName, rememberSession, restoreSession, sessionKey } from '../src/features/studio/employee'

const area = () => {
  const values = new Map<string, string>()
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v),
    removeItem: (k: string) => void values.delete(k) }
}
// Local storage belongs to the browser. Session storage starts empty in each new tab.
const newTab = () => { vi.stubGlobal('sessionStorage', area()); restoreSession() }
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('localStorage', area()); newTab() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('keeps a new tab signed in for 30 days and no longer', () => {
  rememberSession('an.tm@acb.example', 'Alex Sample')
  vi.advanceTimersByTime(29 * 86400000)
  newTab()
  expect([employeeSession(), googleName()]).toEqual(['procurement', 'Alex Sample'])
  vi.advanceTimersByTime(86400000)
  newTab()
  expect([employeeSession(), googleName()]).toEqual([undefined, undefined])
})
it('forgets the person in every new tab after sign-out', () => {
  rememberSession('an.tm@acb.example', 'Alex Sample')
  newTab()
  forgetSession()
  expect(employeeSession()).toBeUndefined()
  newTab()
  expect(employeeSession()).toBeUndefined()
})
it('leaves the employee chosen in an open tab alone', () => {
  sessionStorage.setItem(sessionKey, 'linh.nn@acb.example')
  rememberSession('an.tm@acb.example', 'Alex Sample')
  restoreSession()
  expect(employeeSession()).toBe('atm')
  expect(sessionStorage.getItem(googleKey)).toBeNull()
})
it('ignores a copy that is damaged or names nobody', () => {
  for (const value of ['{', '1', '{"username":"root","expires":9e15}', '{"username":"an.tm@acb.example"}']) {
    localStorage.setItem('atoms.signed-in', value)
    newTab()
    expect(employeeSession()).toBeUndefined()
  }
  rememberSession('someone@else.example')
  newTab()
  expect(employeeSession()).toBeUndefined()
})
