// Retain the live renderer across short detours. Use the same budget for a
// hidden browser tab and for navigating away from the scene inside Studio.
export function sceneLifetime(memoryGB?: number) {
  return memoryGB !== undefined && memoryGB <= 4 ? 30_000 : 180_000
}

export function observeScene(
  document: Document,
  visible: boolean,
  memoryGB: number | undefined,
  resume: () => void,
  expire: () => void,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  function update() {
    if (visible && !document.hidden) {
      clearTimeout(timer)
      timer = undefined
      resume()
    } else {
      timer ??= setTimeout(expire, sceneLifetime(memoryGB))
    }
  }
  update()
  document.addEventListener('visibilitychange', update)
  return () => {
    document.removeEventListener('visibilitychange', update)
    clearTimeout(timer)
  }
}
