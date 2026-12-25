import {useState} from 'react'
import {ArrowDown,ArrowUp,Check,ChevronRight,ClipboardPaste,CodeXml,Copy,Database,Hash,KeyRound,
  ListFilter,LockKeyhole,PanelLeft,Play,Search,Table2,TableProperties,Type} from 'lucide-react'
import {useLanguage} from '../../language'
import {freeMode,money,next,ready} from './model'
import {label} from './story'
import {Cmd,Copyable,CopyButton,type Desk,useTableFocus} from './Controls'
import {compare,example,query,records,tables,type Table} from './query'
import type {QueryView} from './work'
import {businessTable} from './training'

function display(value:string|number){
  return typeof value==='number'?money(value):value
}
function view(db:QueryView,source:Desk['s']['source'],reverse:boolean){
  if(db.ran!==undefined){
    try{return {...query(db.ran,source.orders),error:''}}
    catch(e){return {rows:[],columns:[],table:db.table,error:(e as Error).message}}
  }
  const list=records(source.orders,db.table)
  if(reverse)list.reverse()
  const key=db.filter.trim().toLowerCase()
  const rows=key?list.filter(row=>Object.values(row).some(v=>String(v).toLowerCase().includes(key))):list
  return {rows,columns:tables[db.table],table:db.table,error:''}
}

export function DatabaseApp({s,room}:Desk){
  const {t}=useLanguage()
  const db=s.work.db
  const [picked,pick]=useState<number>()
  const [tree,toggle]=useState(true)
  const {order}=db
  const [input,type]=useState<string>()
  const [draft,edit]=useState<string>()
  const {table,rows,columns,error}=view(db,s.source,s.round==='challenge')
  const value=input??db.filter
  const guided=s.guide&&s.steps.includes('read')&&s.status==='working'
  const lookup=guided&&db.filter.toUpperCase()===s.message.code&&ready(s,'lookup')
  const matched=!freeMode(s)&&s.steps.includes('lookup')&&db.ran===undefined&&table==='orders'&&db.filter===s.query
  const copied=s.steps.includes('price')
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'manual'})}
  const focus=useTableFocus('tr[data-match=true] .db-amount',String(matched)+s.query+order?.name+order?.direction)
  const message:Record<string,string>={
    readonly:t('Chỉ hỗ trợ SELECT trên dữ liệu mẫu.','Only SELECT queries over the sample data are supported.'),
    column:t('Không tìm thấy cột. Mở cây bảng để xem tên cột.','Unknown column. Check the column names in the navigator.'),
    table:t('Bảng hiện có là orders và invoices.','Available tables are orders and invoices.'),
    value:t("Đặt giá trị văn bản trong dấu nháy đơn, ví dụ 'PO-008'.","Use single quotes around text, e.g. 'PO-008'."),
    numeric:t('Hàm này cần một cột số.','This function requires a numeric column.'),
    duplicate:t('Hãy đặt tên cột khác nhau với AS.','Choose distinct column names using AS.'),
    limit:t('LIMIT cần số nguyên không âm.','LIMIT requires a non-negative integer.')
  }
  const sql=draft??db.sql
  function patch(values:Partial<QueryView>){
    pick(undefined)
    room.work({type:'database',patch:{order:undefined,...values}})
  }
  function run(){
    type(undefined)
    patch({sql,ran:sql,filter:'',editor:true})
    edit(undefined)
  }
  function filter(raw:string){
    const key=raw.trim()
    type(undefined)
    if(guided&&key.toUpperCase()===s.message.code){
      room.perform('search',key)
    }else patch({filter:key,ran:undefined})
  }
  function browse(item:Table){
    type(undefined);edit(undefined)
    patch({table:item,filter:'',ran:undefined,editor:false})
  }
  if(order&&columns.includes(order.name))rows.sort((a,b)=>order.direction*compare(a[order.name],b[order.name]))
  const active=picked===undefined?(matched?rows[0]:undefined):rows[picked]
  const exportable=s.teaching?.active&&businessTable(db,s.source.orders)
  const data=[columns.join('\t'),...rows.map(row=>columns.map(c=>row[c]).join('\t'))].join('\n')
  return <div className="wk-db" data-tree={tree}>
    <div className="db-toolbar">
      <button title={t('Cây cơ sở dữ liệu','Database navigator')} onClick={()=>toggle(!tree)}><PanelLeft/></button>
      <Database/><b>Database</b><i className="db-separator"/><span className="db-live"/> finance
      <ChevronRight/>public<ChevronRight/><Table2/>{table}
      <span className="db-readonly"><LockKeyhole/>{t('Chỉ đọc','Read only')}</span>
    </div>
    <aside className="db-tree">
      <header>Database Navigator</header>
      <details open><summary><Database/> finance <small>{s.source.source}</small></summary>
        <details open><summary><Table2/> public</summary>
          {(Object.keys(tables) as Table[]).map(item=><div className="db-relation" key={item}>
            <button aria-pressed={table===item} onClick={()=>browse(item)}><Table2/>{item}</button>
            {item===table&&tables[item].map(col=><span key={col}>
              {col==='code'?<KeyRound/>:['amount','billed','delta'].includes(col)?<Hash/>:<Type/>}
              {col}<small>{['amount','billed','delta'].includes(col)?'int8':'varchar'}</small></span>)}
          </div>)}
        </details>
      </details>
      <div className="db-source"><Database/> {s.source.source} · {s.source.revision.slice(0,8)}</div>
    </aside>
    <section className="db-editor">
      <div className="db-tabs">
        {(['orders','invoices'] as const).map(item=><button key={item} aria-pressed={!db.editor&&table===item} onClick={()=>browse(item)}>
          <Table2/>{item}</button>)}
        <button aria-pressed={db.editor} onClick={()=>{
          if(db.editor){browse(table);return}
          const preset=db.filter&&/^PO-\d+$/i.test(db.filter)&&!db.ran&&db.sql===example?
            "SELECT * FROM "+table+" WHERE code = '"+db.filter.toUpperCase()+"'":db.sql
          edit(undefined);patch({editor:true,sql:preset})
        }}><CodeXml/>SQL</button>
        <small>{rows.length} {t('bản ghi','records')}</small></div>
      {db.editor&&<div className="db-sql">
        <textarea aria-label={t('Câu truy vấn SQL','SQL query')} placeholder={'SELECT * FROM '+table+' LIMIT 10'} value={sql} maxLength={2048} spellCheck={false}
          onFocus={pause} onChange={e=>edit(e.target.value)} onBlur={()=>{if(draft!==undefined){patch({sql:draft});edit(undefined)}}}
          onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run()}}}/>
        <div><button onClick={run} disabled={!sql.trim()}><Play/>{t('Chạy SQL','Run SQL')}</button>
          <small>Ctrl + Enter</small>
          <button onClick={()=>edit(s.teaching?.active?'SELECT code, billed, amount FROM '+table+'\nWHERE amount > 80000000 ORDER BY amount DESC LIMIT 3':'SELECT * FROM '+table+' LIMIT 10')}>{t('Ví dụ','Example')}</button>
          <span>SELECT · WHERE · AND · LIKE · ORDER BY · LIMIT · COUNT · SUM · AVG · MIN · MAX</span></div>
      </div>}
      <div className="wk-search">
        <label><ListFilter/><input type="search" data-entry="search" maxLength={100}
          aria-label={t('Tìm mã PO','Find PO')} placeholder={t('Lọc theo mã, nhà cung cấp, số tiền…','Filter by code, supplier, amount…')}
          value={value} onFocus={pause} onChange={e=>type(e.target.value)}
          onBlur={()=>{if(input!==undefined)filter(input)}} onKeyDown={e=>{
            if(e.key==='Enter')e.currentTarget.blur()
            if(e.key==='Escape')type(undefined)
          }}/></label>
        {!freeMode(s)&&<Cmd s={s} room={room} op="search"><ClipboardPaste/>{label('search',t)}</Cmd>}
        <button data-work="lookup" onClick={()=>lookup?room.perform('lookup'):filter(value)}>
          <Search/>{t('Tra cứu','Find order')}</button>
      </div>
      {error&&<div className="db-error" role="alert">{message[error]??t('Kiểm tra lại cú pháp SELECT hoặc chọn Ví dụ.',
        'Check the SELECT syntax or choose Example.')}</div>}
      <div ref={focus} className="wk-scroll">
        {!!columns.length&&<table aria-label={t('Kết quả truy vấn','Query results')}><thead><tr><th>#</th>
          {columns.map(col=><th key={col} aria-sort={order?.name!==col?undefined:order.direction===1?'ascending':'descending'}>
            <button onClick={()=>{pause();patch({order:{name:col,direction:order?.name===col&&order.direction===1?-1:1}})}}>
            {col==='code'?<KeyRound/>:typeof rows[0]?.[col]==='number'?<Hash/>:<Type/>}{col}
            {order?.name===col&&(order.direction===1?<ArrowUp/>:<ArrowDown/>)}</button></th>)}
        </tr></thead><tbody>{rows.map((row,i)=>{
          const found=matched&&row.code===s.query
          return <tr key={i} data-match={found} data-picked={picked===i}
            onClick={e=>{if(!(e.target as HTMLElement).closest('button,.wk-copy')){pause();pick(i)}}}>
            <th>{i+1}</th>
            {columns.map(col=><td key={col} className={col==='amount'?'db-amount':undefined}>
              <Copyable data={String(row[col])} room={room} op={found&&col==='amount'?'price':undefined}>{display(row[col])}</Copyable>
              {found&&col==='amount'&&<Cmd s={s} room={room} op="price" title={label('price',t)}>
                {copied?<Check/>:<Copy/>}<span>{copied?t('Đã sao chép','Copied'):t('Sao chép','Copy')}</span></Cmd>}
            </td>)}
          </tr>
        })}</tbody></table>}
        {!error&&!rows.length&&<p className="db-empty">{t('Không có kết quả','No results')} {db.ran===undefined&&db.filter}</p>}
      </div>
      <div className="db-results">
        <div><b><TableProperties/>{t('Chi tiết dòng','Record')}</b><small>{table}</small></div>
        {active?<dl>{columns.map(k=><div key={k}><dt>{k}</dt><dd>{display(active[k])}</dd></div>)}</dl>:
          <p>{t('Chọn một dòng để xem chi tiết.','Select a row to view record details.')}</p>}
      </div>
      <div className="db-status"><span className="db-live"/>{s.source.source}
        <span>{rows.length} {t('dòng','rows')}</span>
        {s.teaching?.active&&<button className="wk-export" disabled={!exportable||!!Object.keys(s.work.blank).length}
          title={!exportable?t('Thử SELECT, WHERE, ORDER BY hoặc LIMIT.','Try SELECT, WHERE, ORDER BY or LIMIT.'):
            Object.keys(s.work.blank).length?t('Cần Sheet1 trống.','Sheet1 must be empty.'):undefined}
          onClick={()=>room.send({kind:'transfer'})}>{t('Đưa sang Sheets','Send to Sheets')}</button>}
        {!!rows.length&&<CopyButton value={data} title={t('Sao chép bảng','Copy results')}/>}</div>
    </section>
  </div>
}
