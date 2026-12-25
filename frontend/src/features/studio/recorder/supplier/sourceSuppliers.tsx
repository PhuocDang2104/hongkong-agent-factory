import { useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDownAZ, ArrowUpAZ, ArrowUpRight, ChevronDown, Eye, Grid3X3, Sheet } from 'lucide-react'
import { useLanguage } from '../../language'
import type { SourceProps } from './types'
import { Back, Empty, matches, SourceSearch, Viewer, type RecordRow } from './sourceCommon'

const letters = 'ABCD'
const unusedColumns = [...'EFGHIJKLMN']
const blanks = unusedColumns.map(letter => <td key={letter} aria-hidden/>)
const state = (row: RecordRow) => row.active ? 'Active' : 'Inactive'

export function Suppliers({rows, selected, detail, open, back, visit}: SourceProps) {
  const {t} = useLanguage()
  const [query, search] = useState('')
  const [filter, restrict] = useState('')
  const [order, sort] = useState({index:0, asc:true})
  const [lines, showLines] = useState(true)
  const [cell, select] = useState('A2')
  const sheet = useRef<HTMLDivElement>(null)
  const name = t('Danh sách nhà cung cấp', 'Supplier register')
  const labels = [t('Mã NCC', 'Vendor ID'), t('Hợp đồng', 'Contracts'), t('Nhà cung cấp', 'Supplier'), t('Trạng thái', 'Status')]
  const groups = new Map<string, RecordRow[]>()
  for (const row of rows) {
    const group = groups.get(row.vendorId)
    if (group) group.push(row)
    else groups.set(row.vendorId, [row])
  }
  const values = (group:RecordRow[]) => [
    group[0].vendorId, group.map(row => row.id).join(', '), group[0].supplier, state(group[0]),
  ]
  const visible = [...groups.values()].filter(group => group.some(row => matches(query, row, state(row))) &&
    (!filter || filter === state(group[0]))).sort((a,b) =>
    (order.asc ? 1 : -1) * values(a)[order.index].localeCompare(values(b)[order.index]))
  const active = detail && rows.find(row => row.id === selected)
  const source = active ? 'D' + (visible.findIndex(group => group.includes(active)) + 2) : cell
  const y = Number(source.slice(1))
  const x = letters.indexOf(source[0])
  const address = y <= visible.length + 1 ? source : 'A1'
  const value = address === 'A1' ? labels[0] : (y === 1 ? labels : values(visible[y-2]))[x]
  const reset = () => {select('A2'); sheet.current?.scrollTo(0, 0)}
  function activate(target: string) {
    select(target)
    if (detail) back()
    requestAnimationFrame(() => {
      sheet.current?.querySelector('[data-cell="' + target + '"]')?.scrollIntoView({block:'nearest', inline:'nearest'})
      sheet.current?.focus({preventScroll:true})
    })
  }
  function navigate(event:KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' && event.target === event.currentTarget && visible[y-2]) {
      event.preventDefault()
      open(visible[y-2][0].id)
      return
    }
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy) return
    event.preventDefault()
    const col = letters[x + dx]
    if (col && y + dy >= 1 && y + dy <= visible.length + 1) activate(col + (y + dy))
  }
  function changeOrder(index:number) {
    sort({index, asc:index !== order.index || !order.asc})
    reset()
  }
  const gridLabel = t('Đường lưới', 'Gridlines')
  const sortLabel = t('Sắp xếp theo tên', 'Sort by name')
  return <div className="ss-excel" data-detail={!!active}>
    <div className="ss-x-top">
      <strong><i className="ss-waffle"/>Excel</strong>
      <span>{name}.xlsx</span><Viewer/>
    </div>
    <div className="ss-x-ribbon">
      <strong>{t('Dữ liệu', 'Data')}</strong>
      <SourceSearch value={query} onChange={text => {search(text); reset(); if (detail) back()}}
        label={t('Tìm trong bảng', 'Find in sheet')}/>
      <select value={filter} aria-label={labels[3]} onChange={e => {restrict(e.target.value); reset(); if (detail) back()}}>
        <option value="">{t('Tất cả', 'All')}</option><option>Active</option><option>Inactive</option>
      </select>
      <button title={sortLabel} aria-label={sortLabel} onClick={() => changeOrder(2)}>
        {order.index === 2 && order.asc ? <ArrowUpAZ/> : <ArrowDownAZ/>}
      </button>
      <button title={gridLabel} aria-label={gridLabel} aria-pressed={lines} onClick={() => showLines(!lines)}><Grid3X3/></button>
      <span><Eye/>{t('Chỉ xem', 'Viewing')}</span>
    </div>
    <div className="ss-x-formula">
      <span>{address}</span><i>ƒx</i><output>{value}</output>
    </div>
    <div className="ss-x-body">
      <div className="ss-x-sheet" data-lines={lines} tabIndex={0} aria-label={name} ref={sheet} onKeyDown={navigate}
        onFocus={e => {
          const address = e.target.closest<HTMLElement>('[data-cell]')?.dataset.cell
          if (address) select(address)
        }}>
        <table aria-label={name}>
          <thead>
            <tr><th/>{[...letters, ...unusedColumns].map(letter => <th key={letter} data-here={address[0] === letter}>{letter}</th>)}</tr>
            <tr><th>1</th>{labels.map((label, i) => <th key={label} data-cell={letters[i] + '1'}
              data-current={address === letters[i] + '1'}
              aria-sort={order.index === i ? order.asc ? 'ascending' : 'descending' : undefined}>
              <button onClick={() => changeOrder(i)}>{label}
                <ChevronDown data-sort={order.index === i && order.asc}/>
              </button>
            </th>)}{blanks}</tr>
          </thead>
          <tbody>
            {visible.map((group, i) => {
              const row = group[0]
              const cellProps = (col:string) => ({
                'data-cell': col + (i+2), 'data-current': address === col + (i+2),
                onClick: () => activate(col + (i+2)),
              })
              return <tr key={row.vendorId}>
                <th data-here={y === i+2}>{i+2}</th>
                <td {...cellProps('A')}>
                  <button onClick={e => {e.stopPropagation(); open(row.id)}}>{row.vendorId}</button>
                </td>
                <td {...cellProps('B')}>
                  {group.map(contract => <button key={contract.id} data-pick={contract.id}
                    onClick={e => {e.stopPropagation(); open(contract.id)}}>{contract.id}</button>)}
                </td>
                <td {...cellProps('C')}>{row.supplier}</td>
                <td {...cellProps('D')} data-active={row.active}>{state(row)}</td>
                {blanks}
              </tr>
            })}
            {visible.length > 0 && Array.from({length:18}, (_, i) =>
              <tr key={i} aria-hidden><th>{visible.length + i + 2}</th><td/><td/><td/><td/>{blanks}</tr>)}
          </tbody>
        </table>
        {!visible.length && <Empty reset={() => {search(''); restrict(''); reset()}}/>}
      </div>
      {active && <aside className="ss-x-details">
        <Back label={name} back={back}/>
        <h2>{active.supplier}</h2>
        <button className="ss-x-fact" data-work="registry" data-fact data-active={active.active} onClick={() => activate(source)}>
          <span>{active.vendorId}</span><b>{state(active)}</b>
          <small><Sheet/>{t('Đến ô', 'Go to cell')} {source}</small>
        </button>
        <h3>{t('Hợp đồng', 'Contracts')} · SAP Ariba</h3>
        {groups.get(active.vendorId)?.map(row =>
          <button key={row.id} className="ss-x-link" data-here={row === active} onClick={() => visit('ariba', row.id)}>
            <span>{row.id}<small>{row.title}</small></span><ArrowUpRight/>
          </button>)}
      </aside>}
    </div>
    <div className="ss-x-footer">
      <button onClick={() => {reset(); if (detail) back()}}><Sheet/>{t('Nhà cung cấp', 'Suppliers')}</button>
      <span>{visible.length} / {groups.size} {t('dòng', 'rows')}</span>
    </div>
  </div>
}
