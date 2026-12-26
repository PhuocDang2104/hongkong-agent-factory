import { localTenderSource } from './origins'
import { useLanguage } from './language'

// Only the public fixture anchors become links. Never trust URLs supplied by a scraped page.
export function ResultText({line}: {line:string}) {
  const {t} = useLanguage()
  const origin = / \| (\/tenders\.html#notice-\d{1,3})$/.exec(localTenderSource(line))
  if (!origin) return <>{line}</>
  return <>{line.slice(0,origin.index)} · <a href={origin[1]} target="_blank" rel="noopener noreferrer">
    {t('Xem nguồn', 'Source')} ↗
  </a></>
}
