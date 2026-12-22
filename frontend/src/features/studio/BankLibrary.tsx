import { requestLabel, recordLabel } from './recordCopy'
import { staff, roles } from './employee'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FileText, Search } from 'lucide-react'
import { useLanguage } from './language'
import { clean } from './composer'
import { review, vnd, type Bank } from './bank'
import './bank.css'

function register(bank: Bank, vi: boolean) {
  const date = bank.profile[0].asOf
  return {
    policies: bank.policies.map(p => ({ code: p.code, title: vi ? p.title : p.en,
      meta: p.owner + ' · v' + p.version, note: vi ? p.rule : p.english, terms: p.terms })),
    requests: bank.requests.map(r => {
      const exceptions = review(bank, r, vi)
      const quotes = bank.quotes.filter(q => q.request === r.code)
      const orders = bank.orders.filter(o => o.request === r.code)
      return { code: r.code, title: requestLabel(r.title, vi), meta: vnd(r.amount) + ' · ' + r.expense,
        note: [
          r.costCentre + ' · ' + r.vendor + ' · ' + bank.vendors.find(v => v.code === r.vendor)?.name,
          (vi ? 'Ngân sách ' : 'Budget ') + vnd(r.budget) + ' · ' + r.maker + ' → ' + (r.checker || '—'),
          ...exceptions, ...quotes.map(q => [q.code, q.vendor, vnd(q.amount), q.validTo].join(' · ')),
          ...orders.map(o => [o.code, o.receipt ?? 'GRN —', o.invoice, vnd(o.billed)].join(' · ')),
        ].join('\n'), terms: '' }
    }),
    terminals: (bank.terminals ?? []).map(r=>({ code:r.code,title:r.zone,meta:r.owner,note:r.policy,terms:'' })),
    balances: (bank.balances ?? []).map(r=>({code:r.code,title:r.terminal,meta:r.date,terms:r.policy,
      note:[r.policy,vnd(r.opening)+' + '+vnd(r.load)+' − '+vnd(r.dispensed)+' = '+vnd(r.opening+r.load-r.dispensed),
        (vi?'Kiểm đếm ':'Counted ')+(r.counted === null?'—':vnd(r.counted))].join('\n')})),
    journals: (bank.journals ?? []).map(r=>({code:r.code,title:r.terminal,meta:r.date,terms:r.policy,
      note:[r.policy,'ATM '+ (r.journal===null?'—':vnd(r.journal)), 'Switch '+vnd(r.switch),
        'GL '+vnd(r.debit)+' − '+vnd(r.reversed)+' · '+r.postings+(vi?' bút toán':' postings')].join(' · ')})),
    disputes: (bank.disputes ?? []).map(r=>({code:r.code,title:r.transaction,meta:r.opened+' · '+recordLabel(r.state, vi),terms:'',
      note:[r.policy,r.owner,r.evidence ? (vi?'Đã nhận chứng từ':'Evidence received'):(vi?'Thiếu chứng từ':'Missing evidence')].join(' · ')})),
    findings: (bank.findings ?? []).map(r=>({code:r.code,title:r.unit+' · '+r.control,meta:r.cycle,terms:'',
      note:[r.policy,recordLabel(r.severity, vi),bank.actions?.find(a=>a.finding===r.code)?.code].join(' · ')})),
    actions: (bank.actions ?? []).map(r=>({code:r.code,title:r.finding,meta:r.owner+' · '+recordLabel(r.state, vi),terms:'',
      note:[r.policy,'v'+r.revision,(vi?'Hạn ':'Due ')+r.due,...bank.proofs?.filter(p=>p.action===r.code).map(p=>p.code) ?? []].join(' · ')})),
    proofs: (bank.proofs ?? []).map(r=>({code:r.code,title:r.action,meta:r.reviewer,terms:'',
      note:[r.policy,'v'+r.revision,(vi?'Hiệu lực đến ':'Valid to ')+r.validTo].join(' · ')})),
    grants: (bank.grants ?? []).map(r=>({code:r.code,title:r.holder+' · '+r.system,meta:r.duty,terms:'',
      note:[r.policy,r.unit+' → '+r.scope,r.validTo,r.revoked?(vi?'Đã thu hồi':'Revoked'):r.validTo<date?(vi?'Quá hạn':'Expired'):''].filter(Boolean).join(' · ')})),
    vendors: bank.vendors.map(v => ({ code: v.code, title: v.name, meta: recordLabel(v.review, vi),
      note: 'NCC-02 · v' + v.revision + ' · ' + v.validTo, terms: '' })),
    services: bank.services.map(s => ({ code: s.code, title: s.title, meta: s.owner + ' · Tier ' + s.tier,
      note: 'HT-05 · ' + s.recovery + ' min / ' + s.lag + ' min · ' + s.platform, terms: 'RTO RPO' })),
    incidents: bank.incidents.map(i => ({ code: i.code, title: i.service + ' · ' + recordLabel(i.impact, vi), meta: 'SC-11',
      note: (vi ? 'Tiếp nhận sau ' : 'Acknowledged after ') + i.acknowledged + ' min', terms: 'SLA' })),
    batches: bank.batches.map(b => ({ code: b.code, title: vnd(b.amount), meta: b.valueDate,
      note: 'LO-10 · ' + b.rows + '/' + b.expectedRows + (vi ? ' dòng · Kê khai ' : ' rows · Declared ') + vnd(b.declared), terms: '' })),
    feeds: bank.feeds.map(f => ({ code: f.code, title: f.title, meta: f.channel + ' · ' + f.date,
      note: f.policy + ' · ' + f.topic + ' · ' + f.publisher, terms: '' })),
  }
}

function Records({ bank }: { bank: Bank }) {
  const { t, vi } = useLanguage()
  const [tab, select] = useState<keyof ReturnType<typeof register>>('policies')
  const [query, type] = useState('')
  const tables = register(bank, vi)
  const labels = { policies: t('Quy định', 'Policies'), requests: t('Mua sắm', 'Purchase requests'),
    terminals:t('Máy ATM','Terminals'),balances:t('Cân quỹ','Cash proof'),journals:t('Nhật ký','Journals'),
    disputes:t('Tra soát','Disputes'),findings:t('Phát hiện','Findings'),actions:t('Khắc phục','Actions'),
    proofs:t('Bằng chứng','Evidence'),grants:t('Quyền','Grants'),
    vendors: t('Nhà cung cấp', 'Suppliers'), services: t('Dịch vụ', 'Services'),
    incidents: t('Sự cố', 'Incidents'), batches: t('Đối soát', 'Batches'), feeds: t('Nguồn tin', 'Feeds') }
  const matches = tables[tab].filter(r => clean(Object.values(r).join(' ')).includes(clean(query.trim())))
  return <div className="bank-body">
    <div className="bank-groups">
      {(Object.keys(tables) as (keyof typeof tables)[]).filter(k=>tables[k].length).map(k =>
        <button key={k} aria-pressed={k === tab} onClick={() => { select(k); type('') }}>{labels[k]} · {tables[k].length}</button>)}
    </div>
    <label><Search size={16}/><input type="search" value={query} onChange={e => type(e.target.value)}
      placeholder={t('Tìm theo mã hoặc nội dung', 'Search references or text')} aria-label={t('Tìm hồ sơ', 'Search records')} /></label>
    <div className="bank-list" tabIndex={0} role="region" aria-label={labels[tab]}>
      {!matches.length && <p>{t('Không tìm thấy hồ sơ.', 'No matching records.')}</p>}
      {matches.map(r => <div className="bank-entry" key={r.code}>
        <div><b>{r.code}</b> {r.title}<small>{r.meta}</small></div>
        <p>{r.note}</p>
        {tab === 'policies' && <div>{['pdf','docx'].map(ext =>
          <a key={ext} href={'/api/v1/acb/documents/' + r.code + '.' + ext} download aria-label={r.code + ' ' + ext}>
            <FileText size={14}/>{ext === 'pdf' ? 'PDF · EN' : 'DOCX · VI'}</a>)}</div>}
      </div>)}
    </div>
  </div>
}

export function BankLibrary({ bank }: { bank: Bank }) {
  const { t, vi } = useLanguage()
  const [open, toggle] = useState(false)
  const library = useRef<HTMLElement>(null)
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
      toggle(false)
      library.current?.querySelector('button')?.focus()
    }
  }}>
    <button className="bank-toggle" aria-expanded={open} onClick={() => toggle(!open)}>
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
    {open && <Records bank={bank}/>}
  </section>
}
