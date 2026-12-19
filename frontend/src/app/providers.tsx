import { createContext, useContext } from 'react'
import type { Agent, User, Preferences } from '@/shared/api/client'
import type { Runtime } from './runtimeConfig'
export type AppState = {
  user: User
  config: Runtime
  agents: Agent[]
  reload: () => void
  prefs: Preferences
  save: (p: Partial<Preferences>) => void
  go: (path: string) => void
}
export const AppContext = createContext<AppState | null>(null)
export function useApp() {
  return useContext(AppContext)!
}
