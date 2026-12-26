// Apply before chat persistence or template approval. Source fixtures are already masked server-side.
export function maskLocal(value: string) {
  return value
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    // The digits in a link pick its file or sheet. The server drops logins and access keys from it, see links.py.
    .replace(/(https?:\/\/[^\s"<>“”]+)|\+?\d(?:[\s.-]?\d){7,}/gi, (_, link?: string) => link ?? '[••••]')
    .replace(/((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+/gi, '$1[••••]')
}
