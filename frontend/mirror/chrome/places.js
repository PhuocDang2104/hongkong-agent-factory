// Where a step took place: a link, the file and sheet name, and the name of the column or field.
// All of it stays in this browser profile. ATOMS asks for it only when the person presses Automate this task.
const named = ['sheet', 'doc']
const whole = [...named, 'drive']
// The only parameters needed to open the same file or sheet again. Others can carry sessions or searches.
const keep = ['gid', 'sourcedoc', 'file', 'docId', 'driveId', 'resid', 'src']
const product = /\s+[-–|]\s+(?:Google \p{L}[\p{L} ]*|(?:Microsoft )?(?:Excel|Word)(?: Online)?|Notion)$/u

// Page text is not trusted. Keep one short line without quotes or control characters.
const line = (text, length) => typeof text === 'string'
  ? text.replace(/[\p{C}\s“”"]+/gu, ' ').trim().slice(0, length) : ''

// "C7" is column C, "B2:D9" is B:D. A label with a long number or an address may name a record or a person,
// so it is left out. In messages and email a label often names the other person, and in documents it says nothing.
const labelled = ['sheet', 'invoice', 'crm', 'issue', 'web']
export function spotName(service, value) {
  const area = /^([A-Z]{1,3})\d*(?::([A-Z]{1,3})\d*)?$/.exec(value)
  if (area) return service === 'sheet' ? area[2] && area[2] !== area[1] ? area[1] + ':' + area[2] : area[1] : ''
  const name = line(value, 60).replace(/[\s:*]+$/, '')
  // While someone drags over cells, the name box shows the size of the range, such as 3R x 2C.
  if (/^\d+\s?\p{L} ?[x×] ?\d+\s?\p{L}$/u.test(name)) return ''
  return !labelled.includes(service) || /\d{3}|@/.test(name) ? '' : name
}

export function locate(service, address, title, tab) {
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
    ? line((title ?? '').trim().replace(product, ''), 120) : ''
  return link.length > 500 ? null : { link, name, sheet: service === 'sheet' ? line(tab, 60) : '' }
}
