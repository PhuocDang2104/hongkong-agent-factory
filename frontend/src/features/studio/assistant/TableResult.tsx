import { columnName, displayCell } from './tableFormat'
import { useLanguage } from '../language'
import type { SheetOutput } from './tableProject'
import './table-result.css'

export function TableResult({sheet,source}:{sheet:SheetOutput;source:string}){
  const {t,vi}=useLanguage()
  const money=source==='orders'&&sheet.columns.includes('billed')
  const manual=source==='register_rows'
  const name=(c:string)=>manual?c:columnName(c,source,vi)
  const missing=sheet.exceptions
  const allFields=Array.from(new Set(missing.flatMap(r=>[...Object.keys(r.row),...r.missing])))
    .filter(k=>!manual || k!=='_rowId')
  return <div className="factory-sheet">
    <h3>{t('Kết quả','Results')} · {sheet.rows.length}{money?' · VND':''}</h3>
    <div className="pip-plan-scroll">
      <table><thead><tr>{sheet.columns.map(k=><th key={k}>{name(k)}</th>)}</tr></thead>
        <tbody>{sheet.rows.map((r,i)=><tr key={manual?r._rowId:i}>{sheet.columns.map(k=>{
          const v=r[k]
          return <td key={k} data-number={typeof v==='number'}>{displayCell(k,v,vi)}</td>
        })}</tr>)}</tbody>
      </table>
    </div>
    {!sheet.rows.length&&<p>{t('Không có dòng phù hợp.','No matching rows.')}</p>}
    <h3>{money?t('Không đối chiếu được','Cannot reconcile'):t('Thiếu dữ liệu','Incomplete rows')} · {missing.length}</h3>
    {missing.length?<div className="pip-plan-scroll"><table><thead><tr>
      {allFields.map(k=><th key={k}>{name(k)}</th>)}<th>{t('Thiếu','Missing')}</th></tr></thead>
      <tbody>{missing.map(({row,missing:fields},i)=><tr key={manual?row._rowId:i}>
        {allFields.map(k=><td key={k}>{displayCell(k,row[k],vi)}</td>)}<td>{fields.map(name).join(', ')}</td>
      </tr>)}</tbody></table></div>:<p>{t('Không có dòng thiếu dữ liệu.','No incomplete rows.')}</p>}
  </div>
}
