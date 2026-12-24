export function preference(key: string) {
  try {
    return localStorage.getItem('atomix.' + key)
  } catch {
    return null
  }
}

export function savePreference(key: string, value: string) {
  try {
    localStorage.setItem('atomix.' + key, value)
  } catch {
    // Use the page's current choice when browser storage is unavailable.
  }
}
