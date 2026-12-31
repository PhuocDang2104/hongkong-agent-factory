import type { Language } from './personalChat'

// Studio always renders in English. Existing records and API payloads can still
// contain both languages, so keep the same lookup interface for those callers.
const english = {
  language: 'en' as Language,
  vi: false,
  t: (_vi: string, en: string) => en,
}

export function useLanguage() {
  return english
}
