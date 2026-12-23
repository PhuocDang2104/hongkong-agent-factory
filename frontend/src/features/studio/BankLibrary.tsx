import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen, Building2, CalendarDays, ChevronDown, CircleAlert, ClipboardCheck, CreditCard, Download,
  FileCheck2, FileSearch, KeyRound, Layers, ListChecks, Logs, MessagesSquare, Rss, Search, SearchX,
  Server, ShoppingCart, Wallet, X,
} from 'lucide-react'
import { staff, roles } from './employee'
import { useLanguage } from './language'
import { clean } from './composer'
import { vnd, type Bank } from './bank'
import { recordGroups, type RecordGroup, type RecordRow, type Policy } from './bankRecords'
import './bank.css'

const icons = {
  policies:BookOpen, requests:ShoppingCart, vendors:Building2, services:Server, incidents:CircleAlert,
  batches:Layers, feeds:Rss, terminals:CreditCard, balances:Wallet, journals:Logs, disputes:MessagesSquare,
  findings:FileSearch, actions:ListChecks, proofs:FileCheck2, grants:KeyRound,
}

function PolicyDetail({ policy }: { policy: Policy }) {
  const { t, vi } = useLanguage()
  const rules = (vi ? policy.rule : policy.english).trim().split(/(?<=[.!?])\s+/)
  return <>
    <ul className="bank-rules">
      {rules.map((rule, index) => <li key={index}>{rule}</li>)}
    </ul>
    <div className="bank-documents">
      <span>{policy.owner} · v{policy.version}</span>
      {['pdf','docx'].map(ext =>
        <a key={ext} href={'/api/v1/acb/documents/' + policy.code + '.' + ext} download
          aria-label={t('Tải xuống', 'Download') + ' ' + policy.code + ' ' + ext + (ext === 'pdf' ? ' English' : ' Tiếng Việt')}
          title={t('Tải xuống', 'Download') + ' ' + policy.code + '.' + ext}>
          <Download aria-hidden="true"/>{ext === 'pdf' ? 'English PDF' : 'Tiếng Việt DOCX'}
        </a>)}
    </div>
  </>
}

function RecordDetail({ row, bank }: { row: RecordRow; bank: Bank }) {
  const { vi, t } = useLanguage()
  if (row.policy) return <PolicyDetail policy={row.policy}/>
  return <>
    {row.issues && <div className={'bank-check ' + (row.issues.length ? 'flagged' : '')}>
      {row.issues.length ? <CircleAlert/> : <ClipboardCheck/>}
      <div>{row.issues.length ? <><strong>{t('Cần kiểm tra', 'Needs review')}</strong>
        {row.issues.map((message,i) => <p key={i}>{message}</p>)}</> :
        t('Chờ kiểm soát viên', 'Ready for checker')}</div>
    </div>}
    {row.related?.map(code => {
      const policy = bank.policies.find(p => p.code === code)
      return policy ? <details className="bank-related" key={code}>
        <summary><BookOpen/>{code} · {vi ? policy.title : policy.en}<ChevronDown/></summary>
        <PolicyDetail policy={policy}/>
      </details> : <span key={code}>{code}</span>
    })}
    <dl className="bank-fields">
      {row.fields?.map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
    {row.quotes && <div className="bank-quotes">
      <strong>{t('Báo giá', 'Quotes')} ({row.quotes.length})</strong>
      {row.quotes.map(q => <div key={q.code}>
        <span>{bank.vendors.find(v => v.code === q.vendor)?.name ?? q.vendor}
          <span>{q.code} · {q.vendor}</span></span>
        <span>{vnd(q.amount)}<span>{t('Hạn ', 'Valid until ')}{q.validTo}</span></span>
      </div>)}
    </div>}
    {row.orders?.map(o => <dl className="bank-fields" key={o.code}>
      <div><dt>{t('Đơn hàng', 'Order')}</dt><dd>{o.code}</dd></div>
      <div><dt>{t('Nghiệm thu', 'Acceptance record')}</dt><dd>{o.receipt || t('Còn thiếu', 'Missing')}</dd></div>
      <div><dt>{t('Hóa đơn', 'Invoice')}</dt><dd>{o.invoice || t('Còn thiếu', 'Missing')}</dd></div>
      <div><dt>{t('Tiền trên hóa đơn', 'Billed amount')}</dt><dd>{vnd(o.billed)}</dd></div>
    </dl>)}
  </>
}

function RecordList({ rows, name, bank, reset }: { rows: RecordRow[]; name: string; bank: Bank; reset: () => void }) {
  const { t } = useLanguage()
  const [expanded, expand] = useState<string | null>(rows[0]?.code ?? null)
  const active = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const item = active.current
    const list = item?.parentElement
    if (!item || !list) return
    const top = item.getBoundingClientRect().top - list.getBoundingClientRect().top
    if (top < 0 || top + item.offsetHeight > list.clientHeight) list.scrollTop += top
  }, [expanded])
  return <div className="bank-list" tabIndex={0} role="region" aria-label={name}>
    {!rows.length && <div className="bank-empty">
      <SearchX/><strong>{t('Không tìm thấy hồ sơ.', 'No matching records.')}</strong>
      <button onClick={reset}>{t('Xóa tìm kiếm', 'Clear search')}</button>
    </div>}
    {rows.map(row => {
      const open = row.code === expanded
      return <div className="bank-entry" key={row.code} ref={open ? active : null}>
        <button className="bank-summary" aria-expanded={open} onClick={() => expand(open ? null : row.code)}>
          <span>
            <span className="bank-title"><strong>{row.title}</strong><span>{row.code}</span></span>
            <span className="bank-description">{row.summary}</span>
          </span>
          <ChevronDown aria-hidden="true"/>
        </button>
        {open && <div className="bank-detail"><RecordDetail row={row} bank={bank}/></div>}
      </div>
    })}
  </div>
}

function matches(row: RecordRow, term: string) {
  if (!term) return true
  return clean([row.code, row.title, row.summary, row.terms, ...Object.values(row.policy ?? {}),
    ...(row.related ?? []), ...(row.issues ?? []), ...(row.fields?.flat() ?? []),
    ...(row.quotes?.flatMap(q => [q.code, q.vendor, q.validTo, vnd(q.amount)]) ?? []),
    ...(row.orders?.flatMap(o => [o.code, o.receipt ?? 'GRN', o.invoice, vnd(o.billed)]) ?? []),
  ].join(' ')).includes(term)
}

function Records({ bank, close }: { bank: Bank; close: () => void }) {
  const { t, vi } = useLanguage()
  const [tab, select] = useState<RecordGroup>('policies')
  const [query, type] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const groups = useMemo(() => recordGroups(bank, vi), [bank, vi])
  const keys = (Object.keys(groups) as RecordGroup[]).filter(k => groups[k].rows.length)
  const { name, hint, rows } = groups[tab]
  const term = clean(query.trim())
  const filtered = rows.filter(r => matches(r, term))
  const category = t('Danh mục', 'Categories')
  const change = (key: RecordGroup) => { select(key); type('') }
  const reset = () => { type(''); input.current?.focus() }
  return <div className="bank-body" role="region" aria-label={t('Hồ sơ và quy định','Records & policies')}>
    <div className="bank-groups" role="group" aria-label={category}>
      <strong>{category}</strong>
      {keys.map(key => {
        const Icon = icons[key]
        return <button key={key} aria-pressed={key === tab} onClick={() => change(key)}>
          <Icon aria-hidden="true"/>{groups[key].name}<span>{groups[key].rows.length}</span>
        </button>
      })}
      <div className="bank-date"><CalendarDays/>{t('Dữ liệu mẫu','Sample data')} · {bank.profile[0].asOf}</div>
    </div>
    <div className="bank-content">
      <div className="bank-heading">
        <h3>{name}</h3>
        <select aria-label={category} value={tab} onChange={e => change(e.target.value as RecordGroup)}>
          {keys.map(key => <option key={key} value={key}>{groups[key].name} ({groups[key].rows.length})</option>)}
        </select>
        <button onClick={close} aria-label={t('Đóng hồ sơ','Close records')}><X/></button>
      </div>
      <p className="bank-hint">{hint}</p>
      <label className="bank-search"><Search aria-hidden="true"/>
        <input ref={input} type="search" value={query} onChange={e => type(e.target.value)}
          placeholder={t('Tìm theo tên, mã hoặc từ khóa', 'Search by name, code or keyword')}
          aria-label={t('Tìm hồ sơ', 'Search records')} />
        <span role="status">{term && filtered.length + ' / ' + rows.length}</span>
      </label>
      <RecordList key={tab + ':' + term} rows={filtered} name={name} bank={bank} reset={reset}/>
    </div>
  </div>
}

export function BankLibrary({ bank }: { bank: Bank }) {
  const { t, vi } = useLanguage()
  const [open, toggle] = useState(false)
  const library = useRef<HTMLElement>(null)
  function close() {
    toggle(false)
    library.current?.querySelector('button')?.focus()
  }
  useEffect(() => {
    if (!open) return
    function outside(e:PointerEvent) {
      if (!library.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown',outside)
    return () => document.removeEventListener('pointerdown',outside)
  },[open])
  const profile = bank.profile[0]
  const role = roles.find(key => staff[key].id === profile.code)
  return <section className="bank-library" ref={library} onKeyDown={e=>{
    if (open && e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }}>
    <button className="bank-toggle" aria-label={t('Hồ sơ và quy định', 'Records & policies')}
      aria-expanded={open} onClick={() => toggle(!open)}>
      <svg className="acb-word" viewBox="0 0 260 103" aria-label="ACB" role="img">
        <path fill="#203f96" fillRule="evenodd" d="M1 97 33 7Q35 2 39 2H58Q62 2 64 7L97 97Q99 100 95 100H79Q76 100 75 97L69 78H29L22 98Q21 100 18 100H4Q0 100 1 97M36 60H62L49 24Z"/>
        <path fill="#203f96" d="M166 95A51 51 0 1 1 166 7L154 23A32 32 0 1 0 154 79Z"/>
        <circle fill="#00aeef" cx="132" cy="51" r="13"/>
        <path fill="#203f96" d="M171 2H222C256 2 263 35 245 47C270 59 262 100 228 100H171V82H225C243 82 243 60 225 60H188V41H221C235 41 235 20 221 20H171Z"/>
      </svg>
      <span><strong>{profile.name}</strong><small>{role ? staff[role][vi ? 'vi' : 'en'] : vi ? profile.team : profile.role} · {profile.platform}</small></span>
      <span className="bank-open">{t('Hồ sơ và quy định', 'Records & policies')}<small>{profile.asOf}</small></span>
      <ChevronDown size={17}/>
    </button>
    {open && <Records bank={bank} close={close}/>}
  </section>
}
