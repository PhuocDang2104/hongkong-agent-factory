import { useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { endpoint, explain, request, type Fields, useServer } from './enterprise'

export function mask(text:string) {
  return text.replaceAll('\0','')
    .replace(/(https?:\/\/[^?#\s]+)[?#]\S*/gi,'$1')
    .replace(/\b(?:authorization|set-cookie|cookie|password|passwd|mật khẩu|(?:access[_ -]?|refresh[_ -]?)?token|api[_ -]?key|secret|số tài khoản|cccd|account number)["']?\s*[:=]\s*[^\n]+/gi,'[secret]')
    .replace(/\b(?:bearer\s+|sk-)[\w.-]+/gi,'[secret]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email]')
    .replace(/(?<!\w)\+?(?:\d[ .-]?){7,18}\d\b/g,'[number]')
}
export function Summary({value}:{value:unknown}) {
  if (value == null || value === '') return <span>—</span>
  if (typeof value !== 'object') return <span>{String(value)}</span>
  const entries = Object.entries(value)
  if (!entries.length) return <span>—</span>
  if (Array.isArray(value)) return <ul>{value.map((item,i) => <li key={i}><Summary value={item}/></li>)}</ul>
  return <dl className="sv-summary">{entries.map(([key,item]) =>
    <div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd><Summary value={item}/></dd></div>
  )}</dl>
}
export function Feedback() {
  const {offline, error, reload, busy, data} = useServer()
  if (offline) return <div role="alert" className="sv-error">
    {offline} · Read only
    <button onClick={() => reload()}><RefreshCw/> Reload</button>
  </div>
  if (busy || !data) return <div className="sv-wait" role="status">Syncing workspace…</div>
  if (error) return <div className="sv-error" role="alert">{error}</div>
  return null
}

/** An explicit EXPLAIN lookup. Neither the prompt nor the returned references enter chat history. */
export function EvidenceLookup({vi}:{vi:boolean}) {
  const [text, write] = useState('')
  const [error, fail] = useState('')
  const [results, show] = useState<Fields[]>()
  const [busy, wait] = useState(false)
  async function search() {
    wait(true)
    fail('')
    show(undefined)
    try {
      const response = await request<{results:Fields[]}>('/knowledge?q='+encodeURIComponent(mask(text.trim())))
      show(response.results)
    } catch(e) {
      fail(explain(e))
    } finally {
      wait(false)
    }
  }
  const label = vi ? 'Tra cứu nguồn nội bộ' : 'Find internal evidence'
  return <details className="sv sv-evidence">
    <summary>{label}</summary>
    <form onSubmit={e => { e.preventDefault(); void search() }} className="sv-row">
      <input aria-label={label} placeholder={vi?'Từ khóa hoặc mã hồ sơ':'Keyword or case ID'}
        maxLength={120} value={text} onChange={e => write(e.target.value)}/>
      <button type="submit" disabled={busy || !text.trim()}><Search/>{vi?'Tìm':'Search'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {results && (results.length ? results.map((row,i) =>
      <section key={i}>
        <Summary value={row}/>
        {typeof row.artifact_id==='string' && !row.reference_only &&
          <a href={endpoint+'/knowledge/files/'+encodeURIComponent(row.artifact_id)} download>
            {vi?'Tải bản lưu đã kiểm tra quyền':'Download authorized source'}
          </a>}
      </section>) : <p>{vi?'Không có kết quả.':'No results.'}</p>)}
  </details>
}
