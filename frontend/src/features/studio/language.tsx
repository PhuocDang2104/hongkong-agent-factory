import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import type { Language } from './personalChat'

const LanguageContext = createContext<{ language: Language; setLanguage: (next: Language) => void } | null>(null)

export function initialLanguage(): Language {
  const selected = new URLSearchParams(location.search).get('lang')
  if (selected === 'vi' || selected === 'en') return selected
  try { return sessionStorage.getItem('atoms.language') === 'vi' ? 'vi' : 'en' }
  catch { return 'en' }
}

export function localizedPath(path: string, language: Language) {
  return language === 'vi' ? path + (path.includes('?') ? '&' : '?') + 'lang=vi' : path
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, select] = useState(initialLanguage)

  useLayoutEffect(() => {
    document.documentElement.lang = language
    try { sessionStorage.setItem('atoms.language', language) } catch { /* URLs also carry the selection. */ }
  }, [language])

  function setLanguage(next: Language) {
    const url = new URL(location.href)
    url.searchParams.set('lang', next)
    history.replaceState(history.state, '', url)
    select(next)
  }

  return <LanguageContext.Provider value={{ language, setLanguage }}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('Missing Factory language provider')
  const vi = context.language === 'vi'
  return { ...context, vi, t: (vietnamese: string, english: string) => vi ? vietnamese : english }
}

export function LanguageSwitch({compact = false}: {compact?:boolean}) {
  const { language, setLanguage, t } = useLanguage()
  return (
    <div className="languages" role="group" aria-label={t('Ngôn ngữ', 'Language')}>
      <span className="thumb" aria-hidden="true" />
      {(['vi', 'en'] as const).map(code => {
        const name = code === 'vi' ? 'Tiếng Việt' : 'English'
        return (
          <button key={code} lang={code} data-lang={code} data-short={code === 'vi' ? 'VN' : 'EN'} aria-label={name}
            aria-pressed={language === code} onClick={() => setLanguage(code)}>
            <span>{compact ? code === 'vi' ? 'VN' : 'EN' : name}</span>
          </button>
        )
      })}
    </div>
  )
}
