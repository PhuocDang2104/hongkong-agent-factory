import { useEffect } from 'react'
export function useKeyboard(onEscape: () => void) {
  useEffect(() => {
    function listen(e: KeyboardEvent) {
      if (e.key === 'Escape') onEscape()
    }
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [onEscape])
}
