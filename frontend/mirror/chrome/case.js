// Input stays inside the extension. Only the 96-bit alias goes to the journal.
export async function caseAlias(seed, code) {
  if (!/^[a-f0-9]{64}$/.test(seed) || !/^(?:IN|PR|REQ|PO|INV|KY|LN|TX|TKT)-[0-9]{1,18}$/.test(code))
    return ''
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(seed),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const bytes = await crypto.subtle.sign('HMAC', key, enc.encode('case\0' + code))
  return Array.from(new Uint8Array(bytes).slice(0, 12), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
