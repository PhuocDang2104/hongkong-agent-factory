// Where a step took place: a link and, for spreadsheets and documents, the file name.
// Both stay in this browser profile. ATOMS asks for them only when the person presses Automate this task.
const named = ['sheet', 'doc']
const whole = [...named, 'drive']
// The only parameters needed to open the same file or sheet again. Others can carry sessions or searches.
const keep = ['gid', 'sourcedoc', 'file', 'docId', 'driveId']
const product = /\s+[-–|]\s+(?:Google \p{L}[\p{L} ]*|(?:Microsoft )?(?:Excel|Word)(?: Online)?|Notion)$/u

export function locate(service, address, title) {
  const url = new URL(address)
  let path = url.pathname
  const query = new URLSearchParams()
  if (whole.includes(service)) {
    const sheet = new URLSearchParams(url.hash.slice(1))
    for (const key of keep) {
      const value = url.searchParams.get(key) ?? sheet.get(key)
      if (value) query.set(key, value)
    }
  } else {
    // Elsewhere the address often names one record or person. Keep only the part all records share.
    const parts = path.split('/')
    const end = parts.findIndex(part => /\d{3}|@|%40/i.test(part) || part.length > 40)
    if (end >= 0) path = parts.slice(0, end).join('/')
  }
  // Google opens the right sheet from the fragment.
  const gid = query.get('gid')
  query.delete('gid')
  const link = url.origin + path + (query.size ? '?' + query : '') + (gid ? '#gid=' + gid : '')
  const name = named.includes(service)
    ? (title ?? '').replace(/[\p{C}\s“”"]+/gu, ' ').trim().replace(product, '').slice(0, 120) : ''
  return link.length > 500 ? null : { link, name }
}
