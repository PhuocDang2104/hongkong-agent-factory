// Match the server's identity masking. Compact values need a label to avoid
// replacing unrelated document references. A checksum is not proof of privacy.
const hkid=/(?<![A-Za-z0-9])[A-Za-z]{1,2}[ \t-]?[0-9]{6}[ \t]*[(（][ \t]*[0-9Aa][ \t]*[)）]/g
const labelled=/((?<![a-z])(?:HK[ \t]*ID|Hong Kong Identity Card|香港身[份分]證)(?:[ \t]*(?:No\.?|Number|號碼?))?[ \t]*[：:#]?[ \t]*)[a-z]{1,2}[ \t-]?[0-9]{6}[ \t-]?[0-9a](?![a-z0-9])/gi

// Apply before chat persistence or template approval. Source fixtures are already masked server-side.
export function maskLocal(value: string) {
  return value
    .replace(hkid, '[masked]')
    .replace(labelled, '$1[masked]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    // The digits in a link pick its file or sheet. The server drops logins and access keys from it, see links.py.
    .replace(/(https?:\/\/[^\s"<>“”]+)|\+?\d(?:[\s.-]?\d){7,}/gi, (_, link?: string) => link ?? '[••••]')
    .replace(/((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+/gi, '$1[••••]')
}
