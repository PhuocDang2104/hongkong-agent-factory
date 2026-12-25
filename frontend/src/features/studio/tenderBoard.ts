import { account } from './shared'

export type Notice = {
  reference: string; state: string; days: number; title: string; action: string; source: string
}
export type Board = {provider: 'Apify' | 'sample'; cached: boolean; rows: Notice[]}
export type TenderEdition = {lines: string[]; label: string}

export function tenderLines(rows: Notice[]) {
  const seen = new Set<string>()
  return [...rows].sort((a,b) => a.days - b.days || a.reference.localeCompare(b.reference)).flatMap(row => {
    if (seen.has(row.reference)) return []
    seen.add(row.reference)
    const due = row.state === 'Open' ? (row.days <= 7 ? 'Due this week' : 'Upcoming') : row.state
    return ['Case | ' + [row.reference, due, row.days + 'd', row.title, row.action, row.source].join(' | ')]
  })
}

// Same public board on installations without an Actor token. Never pass a user URL to Apify.
async function localEdition(): Promise<Notice[]> {
  const response = await fetch('/tenders.html', {credentials:'omit'})
  if (!response.ok) throw Error('Tender board unavailable')
  const page = new DOMParser().parseFromString(await response.text(), 'text/html')
  const rows = Array.from(page.querySelectorAll('article')).map(el => {
    const read = (key:string) => el.querySelector(key)?.textContent?.trim() ?? ''
    return {reference:read('a'), state:read('strong'), days:parseInt(read('small'),10),
      title:read('b'), action:read('p'), source:'/tenders.html#'+el.id}
  })
  if (!rows.length || !rows.every(r => r.reference && Number.isInteger(r.days))) throw Error('Invalid tender board')
  return rows
}

export async function collectBoard(): Promise<TenderEdition> {
  const board = await account?.tenders()
  const live = board?.provider === 'Apify'
  const lines = tenderLines(live ? board.rows : await localEdition())
  const label = live ? board.cached ? 'Apify · cached' : 'Apify · live' : 'Sample board'
  return {lines, label: label + ' · ' + lines.length + ' notices'}
}
