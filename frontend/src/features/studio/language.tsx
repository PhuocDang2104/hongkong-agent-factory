import type { Language } from './personalChat'

// An explicit Canvas or assistant locale changes the document language at startup.
const english = {
  language: 'en' as Language,
  vi: false,
  t: (_vi: string, en: string) => en,
}
const vietnamese = {
  language: 'vi' as Language,
  vi: true,
  t: (vi: string, _en: string) => vi,
}

export function useLanguage() {
  return typeof document !== 'undefined' && document.documentElement.lang === 'vi' ? vietnamese : english
}
