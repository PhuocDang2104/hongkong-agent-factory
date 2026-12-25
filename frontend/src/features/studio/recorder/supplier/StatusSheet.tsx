import {useState} from 'react'
import {ArrowUpRight,Check,ChevronDown,ClipboardPaste,Menu} from 'lucide-react'
import {useLanguage} from '../../language'
import {SheetToolbar,useSheetStyle} from '../workspace/SheetToolbar'
import {useTableFocus} from '../workspace/Controls'
import {calculate,columns,rowCount,type Cells} from '../workspace/formula'
import type {CaseRow,SourceApp} from './types'
import type {Operation} from './walkthrough'

const links:Record<string,[SourceApp,string]>={
  'SAP Ariba':['ariba','Ariba'],'Risk platform':['risk','Risk'],'Supplier register':['suppliers','VN'],'Teams inbox':['teams','Teams'],
}

const widths=[45,135,173,90,109,152,163,150,202,375,...Array<number>(7).fill(112)]
const paste={reference:0,record:1,decision:4}
export function useWorkbook(){
  const [scratch,keep]=useState<Cells>({})
  const [additional,store]=useState<Cells>({})
  const [title,saveName]=useState('Supplier Status Tracker')
  return {scratch,keep,additional,store,title,saveName}
}

type Props={
  workbook:ReturnType<typeof useWorkbook>
  rows:CaseRow[];selected:string;pending?:CaseRow;op?:Operation;select:(id:string)=>void
  visit:(app:SourceApp,id:string)=>void;review?:()=>void;busy:boolean
  canvas?:()=>void;mail?:()=>void
}
export function StatusSheet({workbook,rows,selected,pending,op,select,visit,review,busy,canvas,mail}:Props){
  const {t}=useLanguage()
  const style=useSheetStyle()
  const [name,rename]=useState<string>()
  const {title,saveName,scratch,keep,additional,store}=workbook
  const [filter,set]=useState('all')
  const [query,search]=useState('')
  const [asc,reverse]=useState(false)
  const [blank,change]=useState(false)
  const [choice,choose]=useState('')
  const notes=blank?scratch:additional
  const write=blank?keep:store
  const [past,undo]=useState<Cells[]>([])
  const [future,redo]=useState<Cells[]>([])
  const editable=(key:string)=>blank||columns.indexOf(key[0])>=9
  const update=(key:string,value:string)=>{
    if(!editable(key))return
    undo(stack=>[...stack.slice(-39),notes]);redo([]);write({...notes,[key]:value})
  }
  const waiting=rows.filter(row=>row.eligible).length
  const ready=rows.filter(row=>row.ready).length
  const visible=rows.filter(row=>{
    if(filter==='ready'&&!row.ready||filter==='waiting'&&row.ready||filter==='eligible'&&!row.eligible)return false
    return [row.supplier,row.id,row.vendorId,row.owner,row.title,row.status].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  if(asc)visible.sort((a,b)=>a.days-b.days)
  const next=visible.length+2
  const filling=op==='reference'||op==='record'||op==='decision'?op:undefined
  const result='F'+(pending?next:Math.max(2,visible.findIndex(row=>row.id===selected)+2))
  const cell=pending?(filling?columns[paste[filling]]+next:result):choice||(blank?'A1':result)
  const active=useTableFocus('[data-id="'+cell+'"]',cell)
  const headers=[t('Hợp đồng','Contract'),t('Nhà cung cấp','Supplier'),'Ariba',t('Ngày chờ','Days waiting'),'Risk',
    t('Trạng thái','Status'),t('Phụ trách','Owner'),t('Nguồn','Sources'),'Teams']
  const cells:Cells={...notes}
  if(!blank){
    headers.forEach((value,i)=>{cells[columns[i]+'1']=value})
    const records=pending?[...visible,pending]:visible
    records.forEach((row,i)=>{
      const version=row.riskHistory.at(-1)?.version
      const values=[row.id,row.supplier,row.stage,String(row.days),(version?'v'+version+' · ':'')+row.risk,
        row.status,row.ownerName,row.sources.map(src=>src.id).join(' · '),row.thread]
      const count=row===pending&&filling?paste[filling]:values.length
      values.slice(0,count).forEach((value,j)=>{cells[columns[j]+(i+2)]=value})
    })
  }
  const read=calculate(cells)
  const focus=(key:string)=>active.current?.querySelector<HTMLInputElement>('[data-cell="'+key+'"]')?.focus()
  const switchSheet=(empty:boolean)=>{change(empty);choose('');undo([]);redo([])}
  return <div className="wk-grid supplier-sheet" aria-label="Status sheet">
    <SheetToolbar style={style} title={name??title} name={name} rename={rename}
      saveName={value=>{if(value)saveName(value);rename(undefined)}} pause={()=>{}}
      goTo={id=>id==='rule'?document.querySelector<HTMLInputElement>('.wk-formula input')?.focus():focus(cell)}
      data={[[t('Xếp theo ngày chờ','Sort by days waiting'),()=>reverse(!asc)],
        [t('Mở hợp đồng','Open contract'),()=>visit('ariba',selected)]]}
      canUndo={!!past.length} canRedo={!!future.length}
      undo={forward=>{
        const list=forward?future:past
        const prior=list.at(-1)
        if(!prior)return
        if(forward){redo(list.slice(0,-1));undo([...past,notes])}
        else{undo(list.slice(0,-1));redo([...future,notes])}
        write(prior)
      }}
      action={pending?<button data-work="save" disabled={op!=='save'} className="sheet-save"><Check/>{t('Ghi vào bảng','Save row')}</button>:
        review&&!blank?<button className="sheet-save" onClick={review} disabled={busy}><Check/>{t('Xác nhận và soạn nháp','Confirm & draft')}</button>:
        <small className="wk-local">{t('Dữ liệu mẫu','Sample data')}</small>}
      extra={!blank&&!pending&&<>
        <input type="search" aria-label={t('Tìm trong bảng','Find in sheet')} value={query} onChange={e=>search(e.target.value)}
          placeholder={t('Tìm trong bảng','Find in sheet')}/>
        <select value={filter} onChange={e=>set(e.target.value)} aria-label={t('Lọc trạng thái','Filter status')}>
          <option value="all">{t('Tất cả','All contracts')} ({rows.length})</option>
          <option value="ready">{t('Có thể trình ký','Ready to sign')} ({ready})</option>
          <option value="waiting">{t('Đang chờ','Waiting')} ({rows.length-ready})</option>
          <option value="eligible">{t('Cần nhắc','Needs reminder')} ({waiting})</option>
        </select></>}/>
    <div className="wk-formula">
      <button onClick={()=>focus(cell)}>{cell}<ChevronDown/></button><i>ƒx</i>
      <input aria-label={t('Công thức','Formula')} data-entry="rule" value={cells[cell]??''} maxLength={512}
        readOnly={!editable(cell)} onChange={e=>update(cell,e.target.value)}/>
      {review&&!blank&&<span className="supplier-review">{t('Duyệt cả '+rows.length+' hợp đồng, kể cả dòng ẩn. Sẽ tạo '+waiting+' nháp.',
        'Review all '+rows.length+' contracts including hidden rows. Creates '+waiting+' drafts.')}</span>}
    </div>
    <div className="wk-scroll" ref={active} data-lines={style.grid} data-paint={style.highlight}>
      <table className="wk-cells" aria-label={blank?'Sheet1':'Status sheet'} style={{zoom:style.scale/100,
        width:widths.reduce((x,y)=>x+y),fontFamily:style.font,fontSize:style.size+'pt',fontWeight:style.bold?700:400,
        fontStyle:style.italic?'italic':undefined,textDecoration:style.underlined?'underline':undefined}}>
        <colgroup>{widths.map((size,i)=><col key={i} style={{width:size}}/>)}</colgroup>
        <thead><tr><th/>{[...columns].map(letter=><th key={letter} data-here={cell[0]===letter}>{letter}</th>)}</tr></thead>
        <tbody>{Array.from({length:rowCount},(_,i)=>{
          const n=i+1
          const current=!!pending&&n===next
          const row=blank?undefined:current?pending:visible[n-2]
          return <tr key={n} className={current?'wk-current':''} data-row={current?undefined:row?.id} data-saved={current?undefined:row?.id}>
            <th data-here={n===Number(cell.slice(1))}>{n}</th>
            {[...columns].map((letter,j)=>{
              const id=letter+n
              const tag=row&&j===5&&cells[id]
              const entry=editable(id)
              return <td key={id} data-id={id} data-result={tag?row?.id:undefined}
                className={(cell===id?'wk-focus ':'')+(!blank&&n===1&&j<headers.length?'wk-heading ':'')+(j===3?'wk-number':'')}>
                {row&&j===7&&cells[id]?<div className="supplier-links">{row.sources.map(source=>links[source.system]&&
                  <button key={source.id} aria-label={source.system+' · '+row.id} title={source.system+' · '+source.id}
                    onClick={()=>visit(links[source.system][0],row.id)}>{links[source.system][1]}</button>)}</div>:
                <input data-cell={id} aria-label={id} autoComplete="off" readOnly={!entry} maxLength={512}
                  value={tag?'':entry&&id!==cell?String(read(id)):cells[id]??''}
                  onChange={e=>update(id,e.target.value)}
                  onFocus={e=>{choose(id);if(row)select(row.id);e.target.select()}}/>}
                {tag&&row&&<span className={'wk-tag '+(row.ready?'good':'flag')} data-ready={row.ready}>{row.status}</span>}
                {current&&filling&&j===paste[filling]&&<button data-work={filling} className="wk-cell" aria-label={id}><ClipboardPaste/></button>}
              </td>
            })}
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="wk-sheetbar">
      <button title={t('Đến dòng đầu','Go to first row')} onClick={()=>active.current?.scrollTo(0,0)}><Menu/></button>
      <button aria-current={blank?'true':undefined} onClick={()=>switchSheet(true)}>Sheet1</button>
      <button aria-current={!blank?'true':undefined} onClick={()=>switchSheet(false)}>{t('Hợp đồng','Status sheet')}</button>
      {canvas&&<button onClick={canvas}>Canvas <ArrowUpRight/></button>}
      {mail&&<button onClick={mail}>Gmail <ArrowUpRight/></button>}
      <span>{blank?'Sheet1':visible.length+' '+t('dòng đã kiểm tra','verified rows')}</span>
    </div>
  </div>
}
