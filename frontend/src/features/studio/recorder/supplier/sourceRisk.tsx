import { useState } from 'react'
import { ArrowUpRight, ChevronRight, ClipboardList, FileSearch, History, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../../language'
import type { SourceProps } from './types'
import { Back, Empty, matches, SourceSearch, Viewer, type RecordRow } from './sourceCommon'

const reference = (row: RecordRow) => row.sources.find(s => s.system === 'Risk platform')?.id
const versions = (row: RecordRow) => [...row.riskHistory].sort((a,b) => b.version - a.version)

function Result({status}: {status:string}) {
  return <span className="ss-r-result" data-result={status}>{status}</span>
}

function HistoryPane({row, visit}: {row:RecordRow; visit:SourceProps['visit']}) {
  const {t} = useLanguage()
  const history = versions(row)
  const [version, inspect] = useState<number>()
  const selection = history.find(item => item.version === version) ?? history[0]
  return <div className="ss-r-details">
    <section>
      <h3><History/>{t('Lịch sử phiên bản', 'Version history')}</h3>
      {history.map((assessment, i) => <button key={assessment.version} className="ss-r-version"
        data-work={!i?'assessment':undefined} data-fact={!i || undefined} aria-pressed={selection === assessment} onClick={() => inspect(assessment.version)}>
        <b>v{assessment.version}</b>
        <span>{i ? t('Đã thay thế', 'Superseded') : t('Hiện hành', 'Current')}</span>
        <Result status={assessment.status}/><ChevronRight/>
      </button>)}
      {!history.length && <p className="ss-r-missing" data-fact data-work="assessment">
        <FileSearch/>{t('Chưa tìm thấy bản thẩm định cho hợp đồng này.', 'No assessment found for this contract.')}
      </p>}
    </section>
    <section>
      <h3><ClipboardList/>{t('Chi tiết', 'Details')} {selection && ' · v' + selection.version}</h3>
      <dl>
        <dt>{t('Kết quả', 'Result')}</dt><dd><Result status={selection?.status ?? row.risk}/></dd>
        <dt>{t('Hợp đồng', 'Contract')}</dt>
        <dd><button onClick={() => visit('ariba', row.id)}>{row.id}<ArrowUpRight/></button></dd>
        <dt>{t('Hạng mục', 'Scope')}</dt><dd>{row.title}</dd>
        <dt>{t('Nhà cung cấp', 'Supplier')}</dt>
        <dd><button onClick={() => visit('suppliers', row.id)}>{row.vendorId} · {row.supplier}<ArrowUpRight/></button></dd>
        <dt>{t('Trao đổi', 'Conversation')}</dt>
        <dd><button onClick={() => visit('teams', row.id)}>Procurement × Risk<ArrowUpRight/></button></dd>
      </dl>
    </section>
  </div>
}

export function Risk({rows, selected, detail, open, back, visit}: SourceProps) {
  const {t} = useLanguage()
  const [query, search] = useState('')
  const [result, filter] = useState('')
  const active = detail && rows.find(row => row.id === selected)
  const visible = rows.filter(row => matches(query, row, reference(row) ?? '', row.risk) && (!result || row.risk === result))
    .sort((a,b) => a.vendorId.localeCompare(b.vendorId))
  const title = t('Thẩm định hợp đồng', 'Contract assessments')
  const reset = () => {search(''); filter('')}
  return <div className="ss-risk">
    <div className="ss-r-bar">
      <strong><ShieldCheck/>Risk</strong><span>{t('Rủi ro bên thứ ba', 'Third-party risk')}</span><Viewer/>
    </div>
    <div key={active ? active.id : 'assessments'} className="ss-r-scroll">
      <div>
        {active ? <>
          <Back label={title} back={back}/>
          <h2>{active.id} · {active.supplier}</h2>
          <p>{active.title}{reference(active) && ' · ' + reference(active)}</p>
          <HistoryPane key={active.id} row={active} visit={visit}/>
        </> : <>
          <h2>{title}</h2>
          <div className="ss-r-filters">
            <SourceSearch value={query} onChange={search}
              label={t('Tìm mã hoặc nhà cung cấp', 'Find ID or supplier')}/>
            <select aria-label={t('Kết quả', 'Result')} value={result} onChange={e => filter(e.target.value)}>
              <option value="">{t('Mọi kết quả', 'All results')}</option>
              {[...new Set(rows.map(row => row.risk))].map(status => <option key={status}>{status}</option>)}
            </select>
          </div>
          <section>
            <table aria-label={title}>
              <thead><tr>
                <th>{t('Hợp đồng', 'Contract')}</th><th>{t('Nhà cung cấp', 'Supplier')}</th>
                <th>{t('Mã Risk', 'Risk ID')}</th><th>{t('Phiên bản', 'Version')}</th><th>{t('Kết quả', 'Result')}</th><th/>
              </tr></thead>
              <tbody>{visible.map(row => {
                const latest = versions(row)[0]
                return <tr key={row.id} onClick={e => {if (!(e.target as Element).closest('button')) open(row.id)}}>
                  <td><button data-work={row.id===selected?'lookup':undefined} data-pick={row.id} onClick={() => open(row.id)}>{row.id}</button>
                    <small>{row.title}</small></td>
                  <td>{row.supplier}</td>
                  <td>{reference(row) ?? '–'}</td>
                  <td>{latest ? 'v' + latest.version : '–'}</td>
                  <td><Result status={row.risk}/></td>
                  <td><ChevronRight/></td>
                </tr>
              })}</tbody>
            </table>
            {!visible.length && <Empty reset={reset}/>}
          </section>
        </>}
      </div>
    </div>
  </div>
}
