import { useEffect, useState } from 'react'
export function useRoute() {
  const [path, set] = useState(location.pathname)
  useEffect(() => {
    const pop = () => set(location.pathname)
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  return {
    path,
    go: (next: string) => {
      history.pushState(null, '', next)
      set(next)
    },
  }
}
