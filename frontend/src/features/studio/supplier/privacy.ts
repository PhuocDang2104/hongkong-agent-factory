// Apply before chat persistence or template approval. Source fixtures are already masked server-side.
export function maskLocal(value: string) {
  return value
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\+?\d(?:[\s.-]?\d){7,}/g, '[••••]')
    .replace(/((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+/gi, '$1[••••]')
}
