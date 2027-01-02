// Mirror domain/privacy.py. Descriptions stop at field boundaries, never across rows.
const hkid=/(?<![A-Za-z0-9])[A-Za-z]{1,2}[ \t-]?[0-9]{6}[ \t]*[(（][ \t]*[0-9Aa][ \t]*[)）]/g
const compact=String.raw`[a-z]{1,2}[ \t-]?[0-9]{6}[ \t-]?[0-9a](?![a-z0-9])`
const labelled=new RegExp(String.raw`((?<![a-z])(?:HK[ \t]*ID|Hong Kong (?:ID|Identity Card)|香港身[份分]證)`+
  String.raw`(?:(?:[ \t]*(?:No\.?|Number|號碼?))?(?:[ \t]*[：:#])?|(?=[ \t(（])[^\r\n0-9,;|：:#/，；\[\]]{1,64}[：:#])[ \t]*)`+compact,'gi')
const standalone=new RegExp(String.raw`^([ \t]*)`+compact+String.raw`(?=[ \t]*\r?$)`,'gim')

// Apply before chat persistence or template approval. Source fixtures are already masked server-side.
export function maskLocal(value: string) {
  return value
    .replace(hkid, '[masked]')
    .replace(labelled, '$1[masked]')
    .replace(standalone, '$1[masked]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    // The digits in a link pick its file or sheet. The server drops logins and access keys from it, see links.py.
    .replace(/(https?:\/\/[^\s"<>“”]+)|\+?\d(?:[\s.-]?\d){7,}/gi, (_, link?: string) => link ?? '[••••]')
    .replace(/((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+/gi, '$1[••••]')
}
