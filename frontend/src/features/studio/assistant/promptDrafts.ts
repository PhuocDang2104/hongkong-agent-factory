import {useEffect, useState, type SetStateAction} from 'react'

// The Studio owns this tab's drafts. Nothing here is serialized with the library
// or sent to Pip. The single empty thread gets a new UUID on each unsaved visit.
export class PromptDrafts {
  private values = new Map<string,string>()
  private listeners = new Set<() => void>()

  subscribe = (notify:() => void) => {
    this.listeners.add(notify)
    return () => { this.listeners.delete(notify) }
  }
  read(key:string) { return this.values.get(key) ?? '' }
  write(key:string, next:SetStateAction<string>) {
    const old = this.read(key)
    const value = typeof next === 'function' ? next(old) : next
    if (value === old) return
    if (value) this.values.set(key,value)
    else this.values.delete(key)
    this.listeners.forEach(notify => notify())
  }
  clear = () => {
    this.values.clear()
    this.listeners.forEach(notify => notify())
  }
}

export function usePromptDrafts() {
  const [drafts] = useState(() => new PromptDrafts())
  useEffect(() => {
    // Logout can leave this document frozen in the browser's back/forward cache.
    window.addEventListener('pagehide', drafts.clear)
    window.addEventListener('studio:sign-out', drafts.clear)
    return () => {
      window.removeEventListener('pagehide', drafts.clear)
      window.removeEventListener('studio:sign-out', drafts.clear)
    }
  }, [drafts])
  return drafts
}
