import { useEffect, useState } from 'react'
import { privateWorkspace } from './deployment'

// Resolve the route before recording. A failed Qwen turn never restarts on a browser service.
export function useVoiceRoute() {
  const [route, select] = useState<'checking' | 'browser' | 'qwen' | 'off'>(privateWorkspace ? 'off' : 'checking')
  useEffect(() => {
    if (privateWorkspace) return
    const controller = new AbortController()
    fetch('/api/v1/studio/models', {
      headers: { 'X-Atoms-Client': 'studio' }, cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      if (response.status === 404) return false
      if (!response.ok) throw Error('Voice status unavailable')
      const profile = await response.json()
      return !!profile.live
    }).then(available => {
      if (!controller.signal.aborted) select(available ? 'qwen' : 'browser')
    }).catch(() => { if (!controller.signal.aborted) select('off') })
    return () => controller.abort()
  }, [])
  return route
}
