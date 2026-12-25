import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronRight, FileText, FolderOpen, Rows3 } from 'lucide-react'
import { useLanguage } from '../../language'
import type { SourceProps } from './types'
import { Back, Empty, matches, SourceSearch, Viewer } from './sourceCommon'

type Field = 'id' | 'title' | 'vendorId' | 'stage' | 'days'

export function Ariba({rows, selected, detail, open, back, visit}: SourceProps) {
  const {t} = useLanguage()
  const [query, search] = useState('')
  const [stage, filter] = useState('')
  const [compact, compress] = useState(false)
  const [order, sort] = useState<{field:Field; ascending:boolean}>({field:'vendorId', ascending:true})
  const active = detail && rows.find(row => row.id === selected)
  const visible = rows.filter(row => matches(query, row, row.stage) && (!stage || stage === row.stage))
    .sort((a, b) => (order.ascending ? 1 : -1) * (order.field === 'days' ? a.days - b.days :
      a[order.field].localeCompare(b[order.field])))
  const title = t('Hồ sơ hợp đồng', 'Contract Workspaces')
  const columns = [
    ['id', t('Mã hợp đồng', 'Contract ID')], ['title', t('Tiêu đề', 'Title')],
    ['vendorId', t('Nhà cung cấp', 'Supplier')], ['stage', t('Giai đoạn', 'Stage')],
    ['days', t('Số ngày chờ', 'Days waiting')],
  ] as const
  const density = t('Thu gọn dòng', 'Compact rows')
  const assessment = t('Mở hồ sơ thẩm định', 'Open risk assessment')
  const reset = () => {search(''); filter('')}

  return <div className="ss-ariba">
    <div className="ss-a-shell">
      <strong aria-label="SAP Ariba"><i>SAP</i> Ariba</strong>
      <span>{t('Quản lý hợp đồng', 'Contract Management')}</span>
      <Viewer/>
    </div>
    <div key={active ? active.id : 'search'} className="ss-a-scroll">
      {active ? <>
        <div className="ss-a-path"><Back back={back} label={title}/><ChevronRight/>{active.id}</div>
        <div className="ss-a-heading">
          <FolderOpen/>
          <div><h2>{active.title}</h2><span>{active.id} · {active.supplier}</span></div>
          <button className="ss-a-fact" data-work="terms" data-fact onClick={() => visit('risk', active.id)} title={assessment}>
            <strong data-stage={active.stage}>{active.stage}</strong>
            <span>{active.days} {t('ngày chờ', active.days === 1 ? 'day waiting' : 'days waiting')}</span>
            <small>{assessment}<ArrowUpRight/></small>
          </button>
        </div>
        <div className="ss-a-tabs">
          <strong>{t('Tổng quan', 'Overview')}</strong>
          <button onClick={() => visit('teams', active.id)}>Teams<ArrowUpRight/></button>
          <button onClick={() => visit('suppliers', active.id)}>{t('Nhà cung cấp', 'Supplier')}<ArrowUpRight/></button>
        </div>
        <div className="ss-a-info">
          <section>
            <h3>{t('Thông tin hợp đồng', 'Contract attributes')}</h3>
            <dl>
              <dt>{t('Mã hợp đồng', 'Contract ID')}</dt><dd>{active.id}</dd>
              <dt>{t('Tên hợp đồng', 'Title')}</dt><dd>{active.title}</dd>
              <dt>{t('Nhà cung cấp', 'Supplier')}</dt>
              <dd><button onClick={() => visit('suppliers', active.id)}>{active.supplier} ({active.vendorId})</button></dd>
              <dt>{t('Bộ phận', 'Department')}</dt><dd>Procurement</dd>
              <dt>{t('Giai đoạn', 'Stage')}</dt><dd data-stage={active.stage}>{active.stage}</dd>
              <dt>{t('Số ngày chờ', 'Days waiting')}</dt><dd>{active.days}</dd>
            </dl>
          </section>
          <section>
            <h3>{t('Hợp đồng cùng nhà cung cấp', 'Contracts with this supplier')}</h3>
            {rows.filter(row => row.vendorId === active.vendorId).map(row =>
              <button className="ss-a-related" key={row.id} disabled={row === active} onClick={() => open(row.id)}>
                <FileText/><span>{row.id}<small>{row.title}</small></span>{row.stage}
              </button>)}
          </section>
        </div>
      </> : <>
        <div className="ss-a-query">
          <h2>{title}</h2>
          <div>
            <div><span>{t('Mã, tiêu đề hoặc nhà cung cấp', 'ID, title or supplier')}</span>
              <SourceSearch value={query} onChange={search} label={t('Tìm hợp đồng', 'Search contracts')}/>
            </div>
            <label>{t('Giai đoạn', 'Stage')}
              <select value={stage} onChange={e => filter(e.target.value)}>
                <option value="">{t('Tất cả', 'All')}</option>
                <option>Final</option><option>Draft</option>
              </select>
            </label>
            <button disabled={!stage && !query} onClick={reset}>{t('Đặt lại', 'Reset')}</button>
          </div>
        </div>
        <section className="ss-a-results">
          <h3>{t('Kết quả', 'Search Results')} ({visible.length})
            <button title={density} aria-label={density} aria-pressed={compact} onClick={() => compress(!compact)}>
              <Rows3/>
            </button>
          </h3>
          <table aria-label={title} data-compact={compact}>
            <thead><tr>{columns.map(([field, label]) =>
              <th key={field} aria-sort={field === order.field ? (order.ascending ? 'ascending' : 'descending') : undefined}>
                <button onClick={() => sort({field, ascending:field !== order.field || !order.ascending})}>{label}
                  {field === order.field && (order.ascending ? <ArrowUp/> : <ArrowDown/>)}
                </button>
              </th>)}</tr></thead>
            <tbody>{visible.map(row =>
              <tr key={row.id} onClick={e => {if (!(e.target as Element).closest('button')) open(row.id)}}>
                <td><button data-work={row.id===selected?'contract':undefined} data-pick={row.id} onClick={() => open(row.id)}>{row.id}</button>
                  <small>{row.title}</small>
                </td>
                <td>{row.title}</td>
                <td><button onClick={() => visit('suppliers', row.id)}>{row.supplier}</button><small>{row.vendorId}</small></td>
                <td data-stage={row.stage}>{row.stage}</td>
                <td>{row.days}</td>
              </tr>)}</tbody>
          </table>
          {!visible.length && <Empty reset={reset}/>}
        </section>
      </>}
    </div>
  </div>
}
