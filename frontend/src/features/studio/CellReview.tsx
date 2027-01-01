import { useEffect, useRef, useState } from 'react'
import { canApprove, optionalBlankGroups, type CellDecision, type CellFinding, type ReportTable } from './inputReport'
import { useLanguage } from './language'

type Props={
  table:ReportTable
  progress:string
  disabled:boolean
  error:string
  decide:(cell?:CellDecision|CellDecision[])=>Promise<void>
  finish:(table:ReportTable)=>Promise<void>
}

function Field({table,cell,decide,disabled}:Pick<Props,'table'|'decide'|'disabled'>&{cell:CellFinding}) {
  const {t}=useLanguage()
  const [value,setValue]=useState('')
  const [selection,select]=useState('')
  const index=table.review!.recordIds.indexOf(cell.recordId)
  const fixed=cell.reason==='required_missing'||cell.reason==='binding_mismatch'
  const impact={
    sort:t('Kết quả sắp xếp phụ thuộc vào ô này.','This cell affects the sort order.'),
    flag:t('Ô này quyết định cách đánh dấu dòng.','This cell controls a row flag.'),
    filter:t('Dòng này có thể bị lọc khỏi kết quả.','The filter may exclude this row.'),
    display:t('Kiểm tra ô này trước khi tiếp tục.','Check this cell before continuing.'),
  }
  const reasons:Record<string,string>={
    possible_omission:t('Có thể đã bỏ sót giá trị trong câu.','The source may contain a value that was missed.'),
    labelled_value_missing:t('Có nhãn trong nguồn nhưng ô đang trống.','The source has a label but this cell is empty.'),
    required_missing:t('Thiếu dữ liệu bắt buộc. Từ chối rồi bổ sung nguồn để chạy lại.',
      'A required value is missing. Decline and run again with a complete source.'),
    binding_mismatch:t('Giá trị khác ô gốc. Từ chối rồi kiểm tra lại tệp.',
      'This value differs from the source column. Decline and check the file.'),
    invalid_format:t('Định dạng chưa dùng được với quy tắc này.','This format cannot be used by the rule.'),
    conflicting_values:t('Có nhiều giá trị khác nhau trong nguồn.','The source has conflicting values.'),
    label_conflict:t('Giá trị không khớp với nhãn trong nguồn.','The value does not match its label.'),
    redacted:t('Nguồn chứa dữ liệu đã che.','The source contains masked data.'),
  }
  function act(action:CellDecision['action']){
    void decide({action,recordId:cell.recordId,column:cell.column,...(action==='replace'?{value:value.trim()}:{})})
  }
  return <fieldset disabled={disabled} className="report-cell">
    <legend>{t('Dòng ','Row ')}{index+1} · {table.columns[cell.column]}</legend>
    <div className="cell-current">{table.rows[index]?.cells[cell.column]||t('Ô trống','Empty cell')}</div>
    <p>{reasons[cell.reason]??t('Chưa xác minh được với nguồn.','Could not verify this value.')}{' '}{impact[cell.impact]}</p>
    <label>{table.review!.sourceKind==='ocr'?t('Trích đoạn OCR','OCR excerpt'):t('Trích đoạn nguồn','Source excerpt')}
      <textarea readOnly value={cell.excerpt} onSelect={event=>{
        const {selectionStart,selectionEnd}=event.currentTarget
        select(cell.excerpt.slice(selectionStart,selectionEnd).trim())
      }}/>
    </label>
    {!fixed&&<>
      <div className="cell-choices">
        <button disabled={!selection} onClick={()=>setValue(selection)}>{t('Dùng phần đã chọn','Use selection')}</button>
        <button onClick={()=>act('recheck')}>{t('Kiểm tra lại ô','Recheck cell')}</button>
      </div>
      {cell.suggestion&&<button className="cell-suggestion" onClick={()=>setValue(cell.suggestion)}>
        {t('Dùng gợi ý','Use suggestion')} · {cell.suggestion}
      </button>}
      <label>{t('Giá trị từ trích đoạn','Value from this excerpt')}
        <input value={value} maxLength={180} onChange={event=>setValue(event.target.value)}/>
      </label>
      <div className="cell-choices">
        <button disabled={!value.trim()} onClick={()=>act('replace')}>{t('Lưu giá trị','Save value')}</button>
        {cell.canBlank&&<button onClick={()=>act('blank')}>{t('Xác nhận để trống','Confirm blank')}</button>}
      </div>
    </>}
  </fieldset>
}

export function CellReview({table,progress,error,decide,finish,disabled}:Props) {
  const {t}=useLanguage()
  const heading=useRef<HTMLHeadingElement>(null)
  const review=table.review!
  const pending=review.findings.filter(x=>x.status==='uncertain')
  const ready=canApprove(table)
  useEffect(()=>{heading.current?.focus()},[review.revision])
  return <>
    <div className="report-body report-check">
      <h3 ref={heading} tabIndex={-1}>{ready?t('Kiểm tra kết quả','Review result'):t('Kiểm tra ô dữ liệu','Review cells')}</h3>
      <p role="status">{progress||(ready
        ?t('Kiểm tra bảng này trước khi tiếp tục.','Check this table before continuing.')
        :t('Số ô cần kiểm tra','Cells to check')+' · '+pending.length)}</p>
      {error&&<p role="alert" className="invalid">{error}</p>}
      {optionalBlankGroups(table).map(cells=>{
        const column=cells[0].column
        return <details className="blank-group" key={column+'-'+review.revision}>
          <summary>{table.columns[column]} · {cells.length} {t('ô trống cần kiểm tra','blanks to check')}</summary>
          <p>{t('Chỉ xác nhận nếu tất cả các dòng sau đều thiếu giá trị này. Có thể sửa riêng từng ô bên dưới.',
            'Confirm only if all these rows lack this value. You can edit individual cells below.')}</p>
          <ul>{cells.map(cell=><li key={cell.recordId}>
            <strong>{t('Dòng ','Row ')}{review.recordIds.indexOf(cell.recordId)+1}</strong> · {cell.excerpt}
          </li>)}</ul>
          <button type="button" disabled={disabled} onClick={()=>void decide(cells.map(({recordId,column})=>
            ({recordId,column,action:'blank' as const})))}>
            {t(`Xác nhận để trống ${cells.length} ô`,`Confirm ${cells.length} blanks`)}
          </button>
        </details>
      })}
      {pending.map(cell=><Field key={cell.recordId+'-'+cell.column} table={table} cell={cell}
        disabled={disabled} decide={decide}/>)}
      {ready&&<>
        <p>{table.summary}</p>
        {table.rows.map((row,i)=><dl key={review.recordIds[i]}>
          {row.cells.map((value,j)=><div key={j}><dt>{table.columns[j]}</dt><dd>{value||'—'}</dd></div>)}
        </dl>)}
        {!table.rows.length&&<p>{t('Không còn dòng nào sau khi lọc.','No rows match the filter.')}</p>}
      </>}
    </div>
    <div className="report-actions">
      <button disabled={disabled} onClick={()=>void decide()}>{t('Từ chối','Decline')}</button>
      <button disabled={disabled||!ready} onClick={()=>void finish(table)}>
        {review.requiresReview?t('Chuyển sang duyệt','Continue to approval'):t('Duyệt báo cáo','Approve report')}
      </button>
    </div>
  </>
}
