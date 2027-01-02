import { ArrowDownUp, ChevronDown, Database, Filter, FunctionSquare, Group, Link2, ListFilter, ListOrdered, Table2, Undo2, X, type LucideIcon } from 'lucide-react'
import { useLanguage } from '../../language'
import { describe, nameOf, type Catalog, type Sheet } from './contracts'
import type { Workbook } from './workbook'

const icons:Record<string,LucideIcon>={filter:Filter,sort:ArrowDownUp,join:Link2,group:Group,
  compute:FunctionSquare,select:Table2,take:ListOrdered,unique:ListFilter}

export function Grid({data,max=100}: {data:Sheet;max?:number}) {
  const {t}=useLanguage()
  const columns=Object.keys(data.fields)
  const numeric=(key:string)=>data.fields[key]==='number'?'num':''
  return <div className="lr-grid" tabIndex={0} role="region" aria-label={t('Dữ liệu bảng','Table data')}>
    <table><thead><tr><th>#</th>{columns.map(k=><th key={k} className={numeric(k)}>{k}</th>)}</tr></thead>
      <tbody>{data.rows.slice(0,max).map((row,i)=><tr key={i}><th scope="row">{i+1}</th>
        {columns.map(k=><td key={k} className={numeric(k)}>{row[k]}</td>)}</tr>)}</tbody>
    </table>
    {!data.rows.length && <p>{t('Không có dòng khớp.','No matching rows.')}</p>}
  </div>
}

function ToolInputs({book}: {book:Workbook}) {
  const {t}=useLanguage()
  const {action,fields,change,select,sheet}=book
  const {skill,args}=action
  const {columns,numbers,links}=fields
  const label=t('Cột','Column'),operation=t('Phép tính','Operator')
  function options(n:number,name:string,items:string[],placeholder?:string) {
    return <label>{name}<select value={args[n]} onChange={e=>change(n,e.target.value)}>
      {placeholder && <option value="">{placeholder}</option>}
      {items.map(v=><option key={v} value={v}>{v}</option>)}
    </select></label>
  }
  function text(n:number,name:string,suggestion='',list?:string){
    return <label>{name}<input data-literal={n===2||skill==='take'} value={args[n]} placeholder={suggestion} maxLength={100} list={list}
      onChange={e=>change(n,e.target.value)}/></label>
  }
  const alias=text(3,t('Tên cột mới','New column'),'result')
  if(skill==='sort') return <>{options(0,label,columns)}
    <label>{t('Thứ tự','Order')}<select value={args[1]} onChange={e=>change(1,e.target.value)}>
      <option value="desc">{t('Giảm dần','Descending')}</option><option value="asc">{t('Tăng dần','Ascending')}</option>
    </select></label></>
  if(skill==='join')return <>{options(0,t('Khóa tra cứu','Lookup key'),links.map(l=>l.key))}
    <span className="lr-join">→ {args[1]}.code</span></>
  if(skill==='group')return <>{options(0,t('Nhóm theo','Group by'),columns)}
    {options(1,operation,numbers.length?['count','sum','avg','min','max']:['count'])}
    {args[1]!=='count' && options(2,t('Giá trị','Value column'),numbers)}{alias}</>
  if(skill==='take')return text(0,t('Số dòng','Number of rows'))
  if(skill==='unique')return options(0,t('Giữ dòng đầu theo','Keep first by'),columns)
  if(skill==='select')return <div className="lr-cols">{columns.map(k=>
    <label key={k}><input type="checkbox" checked={args.includes(k)} onChange={()=>select(k)}/>{k}</label>)}</div>
  const formula=skill==='compute'
  const values=formula?[]:[...new Set(sheet.rows.map(row=>String(row[args[0]])))].slice(0,20)
  const matching=columns.filter(k=>sheet.fields[k]===sheet.fields[args[0]] && k!==args[0])
  const choices=sheet.fields[args[0]]==='text'?['=','!=','contains','>','<']:['>','>=','=','!=','<','<=']
  return <>{options(0,label,formula?numbers:columns)}
    {options(1,formula?operation:t('Điều kiện','Comparison'),formula?['-','+','*','/']:choices,t('Chọn dấu','Choose'))}
    {text(2,t('Giá trị hoặc $cột','Value or $column'),matching.length?'$'+matching[0]:'…','lr-values')}
    <datalist id="lr-values">{[...values,...matching.map(k=>'$'+k)].map(v=><option key={v} value={v}/>)}</datalist>
    {formula && alias}</>
}

export function WorkbookView({book,catalog,disabled=false}:{book:Workbook;catalog:Catalog;disabled?:boolean}) {
  const {t}=useLanguage()
  const {action,program,sheet}=book
  return <fieldset className="lr-book" disabled={disabled||book.busy} aria-busy={book.busy}>
    <div className="lr-tabline">
      <label><Database/><select aria-label={t('Chọn bảng','Choose table')} value={program.source}
        disabled={!!program.steps.length} onChange={e=>book.reset(e.target.value)}>
        {Object.keys(catalog.tables).map(k=><option key={k} value={k}>{nameOf(t,k)} · {k}</option>)}
      </select><ChevronDown/></label>
      <span>{sheet.rows.length} {t('dòng','rows')}</span>
      <button className="lr-subtle" disabled={!program.steps.length} onClick={()=>void book.undo()}><Undo2/>{t('Hoàn tác','Undo')}</button>
    </div>
    <div className="lr-tools" role="group" aria-label={t('Công cụ bảng','Sheet tools')}>
      {book.fields.tools.map(k=>{
        const Icon=icons[k]
        return <button key={k} data-tool={k} aria-pressed={action.skill===k}
          onClick={()=>book.choose(action.skill===k?'':k)}><Icon/>{nameOf(t,k)}</button>
      })}
    </div>
    {action.skill && <form className="lr-config" data-table={program.source} data-skill={action.skill}
      data-column={action.args[0]} data-step={program.steps.length}
      onSubmit={e=>{e.preventDefault(); if(book.valid)void book.apply()}}>
      <ToolInputs book={book}/>
      <button className="lr-primary" disabled={!book.valid}>{t('Áp dụng','Apply')}</button>
      <button type="button" className="lr-icon" aria-label={t('Đóng công cụ','Close tool')} onClick={()=>book.choose('')}><X/></button>
    </form>}
    {book.error && <p role="alert">{book.error}</p>}
    <div className="lr-rules" aria-live="polite">
      <span>{t('Đã áp dụng','Applied')}</span>
      {program.steps.length?program.steps.map((step,i)=><span key={i}><b>{i+1}</b>{nameOf(t,step.skill)} · {describe(step,t)}</span>):
        <em>{t('Chưa có thao tác','No steps yet')}</em>}
    </div>
    <Grid data={sheet}/>
    <div className="lr-foot"><span>{program.steps.length}/10 {t('thao tác','steps')}</span>
      {!!program.steps.length && <button className="lr-subtle" onClick={()=>book.reset()}>{t('Làm lại từ đầu','Reset sheet')}</button>}
      {book.busy && <span role="status">{t('Đang cập nhật…','Updating…')}</span>}</div>
  </fieldset>
}
