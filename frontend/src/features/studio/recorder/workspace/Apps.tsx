import {useLayoutEffect,useRef,useState,type ClipboardEvent, type ReactNode} from 'react'
import {ArrowDown,ArrowUp,ArrowUpRight,Check,CheckCheck,ChevronDown,ClipboardPaste,Copy,Database,FileText,FileSpreadsheet,
  Bold,Grid3X3,PaintBucket,Sigma,ChevronRight,CodeXml,Files,FolderOpen,Hash,Italic,KeyRound,ListFilter,LockKeyhole,Menu,MessageSquare,
  PanelLeft,PanelRight,Paperclip,Play,Search,SendHorizontal,Sheet,Star,Table2,TableProperties,Type,Underline,X} from 'lucide-react'
import {useLanguage} from '../../language'
import {delta,fields,formula,isField,money,next,ready,selected,sign,signed,
  type App,type Field,type Op,type State} from './model'
import {label} from './story'
import type {Room} from './room'

export type Desk={room:Room;s:State}
export const icons={messages:MessageSquare,database:Database,sheets:Sheet}
export function SpaceTab({room,app,current,title}:{room:Room;app:App;current:App;title:string}){
  const {t}=useLanguage()
  const Icon=icons[app]
  return <button data-work={app} aria-current={app===current?'page':undefined} className={'wk-tab wk-'+app}
    onClick={()=>room.perform(app)}><Icon/><span>{label(app,t)}<small> – {title}</small></span></button>
}

function Cmd({s,room,op,children,style='',title}:Desk&{op:Op;children?:ReactNode;style?:string;title?:string}){
  const {t}=useLanguage()
  return <button type="button" className={style} title={title} data-work={op} disabled={!ready(s,op)}
    onClick={()=>room.perform(op)}>{children??label(op,t)}</button>
}

function Copyable({data,room,op,children}: {data:string;room:Room;op:Op;children:ReactNode}){
  const {t}=useLanguage()
  function copy(e:ClipboardEvent){
    if(!e.isTrusted)return
    e.preventDefault()
    e.clipboardData.setData('text/plain',data)
    room.perform(op)
  }
  return <span tabIndex={0} className="wk-copy" title={t('Chọn rồi nhấn Ctrl+C để sao chép','Select and use Ctrl+C to copy')}
    onCopy={copy} onKeyDown={e=>{if(e.key==='Enter')room.perform(op)}}>{children}</span>
}

const people:Record<string,[string,string,string]>={
  'SUP-01':['Khánh Linh','Lam Sơn','KL'],'SUP-02':['Hoàng Minh','Minh Hà','HM'],
  'SUP-05':['Thảo Vy','An Phát','TV'],'SUP-06':['Quốc Bảo','Đại Nam','QB']
}
function vendor(name:string){return people[name]?.[1]??name}
function Messages({s,room}:Desk){
  const {t}=useLanguage()
  const m=s.message
  const [search,filter]=useState('')
  const [view,select]=useState<'all'|'files'|'saved'>('all')
  const [details,show]=useState(false)
  const [note,write]=useState('')
  const [notes,append]=useState<string[]>([])
  const person=(po:string)=>people[s.source.orders.find(r=>r.code===po)?.vendor??'']??['Thu Minh','Hà An','TM']
  const [name,supplier,initials]=person(m.code)
  const copied=s.steps.includes('read')
  const contacts=[m,...s.practice.filter(item=>item.invoice!==m.invoice)]
  const time=s.round==='lesson'?'09:12':'09:26'
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const list=contacts.filter(item=>(view!=='saved'||s.rows.some(r=>r.row.invoice===item.invoice))
    &&(person(item.code).join(' ')+' '+item.invoice+' '+item.code).toLowerCase().includes(search.toLowerCase()))
  return <div className="wk-messages">
    <div className="msg-top">
      <b><i className="msg-waffle"/>Messages</b>
      <label><Search/><input type="search" placeholder={t('Tìm người, tin nhắn hoặc mã PO','Search people, messages or PO numbers')}
        aria-label={t('Tìm tin nhắn','Search messages')} value={search} onFocus={pause} onChange={e=>filter(e.target.value)}/></label>
      <div><span>{t('Phòng kế toán','Accounting')}</span><i className="msg-avatar self">AN</i></div>
    </div>
    <div className="msg-side">
      {([['all',MessageSquare,t('Trò chuyện','Chat')],['files',Files,t('Tệp','Files')],['saved',CheckCheck,t('Đã xử lý','Processed')]] as const)
        .map(([v,Icon,title])=><button key={v} aria-pressed={view===v} onClick={()=>{pause();select(v)}}><Icon/>{title}</button>)}
    </div>
    <aside className="msg-list">
      <h2>{view==='files'?t('Tệp đã nhận','Received files'):view==='saved'?t('Đã xử lý','Processed'):t('Trò chuyện','Chat')}
        <button title={t('Tìm trong trò chuyện','Find chats')} onClick={()=>document.querySelector<HTMLInputElement>('.msg-top input')?.focus()}>
          <Search/></button></h2>
      <div><ChevronDown/>{t('Gần đây','Recent')}</div>
      {list.map(item=>{
        const i=contacts.indexOf(item)
        const [who,org,id]=person(item.code)
        const done=s.rows.some(r=>r.row.invoice===item.invoice)
        return <button className="msg-contact" key={item.invoice} aria-current={i===0?'true':undefined} disabled={s.status==='checking'}
          onClick={()=>{
            filter('')
            if(i)room.send({kind:'start',round:s.recipe.length?'replay':'teach',message:item})
            else {pause();show(view==='files'||!details)}
          }}>
          <i className={'msg-avatar a'+i}>{view==='files'?<FileText/>:id}</i>
          <span><b>{view==='files'?item.invoice+'.pdf':who}</b>
            <time>{!i?time:['09:26','09:03','08:47','08:32','08:10','07:55'][i]}</time>
            <small>{org} · {item.invoice} / {item.code}</small></span>
          {done&&<CheckCheck/>}
        </button>
      })}
      {!list.length&&<p>{t('Chưa có cuộc trò chuyện phù hợp.','No matching conversations.')}</p>}
    </aside>
    <article className="msg-chat">
      <div className="msg-person">
        <i className="msg-avatar">{initials}</i><strong>{name}</strong>
        <button aria-pressed={!details} onClick={()=>show(false)}>{t('Trò chuyện','Chat')}</button>
        <button aria-pressed={details} onClick={()=>{pause();show(true)}}>{t('Đã chia sẻ','Shared')}</button>
        <button title={t('Thông tin hóa đơn','Invoice details')} onClick={()=>{pause();show(!details)}}><PanelRight/></button>
      </div>
      <div className="msg-conversation">
        <div className="msg-log">
          <div className="msg-day">{t('Hôm nay','Today')}</div>
          <div className="msg-in"><i className="msg-avatar">{initials}</i>
            <div><small>{name} · {supplier} · {time}</small>
              <p>{t('Chào An, bên mình vừa xuất xong hóa đơn đợt này rồi nhé.','Hi An, we just issued the invoice for this delivery.')}</p>
            </div>
          </div>
          <div className="msg-out"><small>{t('Bạn','You')} · {time}</small>
            <p>{t('Gửi mình mã đơn với tổng tiền để mình đối soát nhé.','Can you send the PO number and total so I can reconcile it?')}</p></div>
          <div className="msg-in"><i className="msg-avatar">{initials}</i>
            <div><small>{name} · {supplier} · {time}</small>
              <div className="msg-bill">
                <p>{t('Đây An nhé, mình gửi kèm bản PDF luôn.','Here you go. I attached the PDF too.')}</p>
                <dl>
                  <div><dt>{t('Số hóa đơn','Invoice ID')}</dt><dd><Copyable data={m.invoice} room={room} op="read">{m.invoice}</Copyable></dd></div>
                  <div><dt>{t('Đơn mua','Order')}</dt><dd><Copyable data={m.code} room={room} op="read">{m.code}</Copyable></dd></div>
                  <div><dt>{t('Tổng tiền','Total')}</dt><dd><Copyable data={String(m.billed)} room={room} op="read">{money(m.billed)} ₫</Copyable></dd></div>
                </dl>
                <button className="msg-attachment" onClick={()=>{pause();show(!details)}}>
                  <FileText/><span>{m.invoice}_{supplier}.pdf<small>PDF · {t('Xem trước','Preview')}</small></span><ChevronRight/>
                </button>
                <Cmd room={room} s={s} op="read" style="msg-copy">
                  {copied?<Check/>:<Copy/>}{copied?t('Đã sao chép','Copied'):t('Sao chép thông tin','Copy details')}</Cmd>
              </div>
            </div>
          </div>
          {notes.map((text,i)=><div className="msg-out" key={i}><small>{t('Ghi chú cá nhân','Private note')}</small><p>{text}</p></div>)}
        </div>
        {details&&<aside className="msg-info">
          <h3>{t('Hóa đơn điện tử','Electronic invoice')}<button onClick={()=>show(false)}><X/></button></h3>
          <small>{t('Chứng từ mô phỏng','Sample document')}</small>
          <strong>{supplier}</strong><p>{m.invoice} · {m.code}</p><hr/>
          <p>{t('Tổng thanh toán','Total due')}</p><strong>{money(m.billed)} ₫</strong>
        </aside>}
      </div>
      <form className="msg-reply" onSubmit={e=>{
        e.preventDefault()
        if(!note.trim())return
        append([...notes.slice(-8),note]);write('')
        requestAnimationFrame(()=>{const el=document.querySelector('.msg-log');if(el)el.scrollTop=el.scrollHeight})
      }}>
        <input maxLength={300} value={note} onChange={e=>write(e.target.value)} onFocus={pause}
          placeholder={t('Nhập ghi chú riêng cho lượt này…','Type a private note for this run…')}/>
        <button type="button" title={t('Mở tệp','View attachment')} onClick={()=>{pause();show(!details)}}><Paperclip/></button>
        <button type="submit" disabled={!note.trim()} title={t('Thêm ghi chú','Add note')}><SendHorizontal/></button>
      </form>
    </article>
  </div>
}

function Entry({s,room,op,value,name,placeholder='',className=''}:Desk&{
  op:Field|'search'|'rule';value:string;name:string;placeholder?:string;className?:string
}){
  const [draft,edit]=useState<string>()
  const human=()=>{
    if(s.control!=='manual'&&s.status==='working')room.send({kind:'control',value:'manual'})
  }
  function finish(raw:string){
    edit(undefined)
    const command=op==='rule'?(raw.replace(/\s/g,'').toUpperCase().startsWith('=D')?'reverse':'forward'):op
    if(raw.trim()&&raw!==value)room.perform(command,raw)
  }
  return <input spellCheck="false" autoComplete="off" aria-label={name} data-entry={op} placeholder={placeholder}
    readOnly={s.status!=='working'} maxLength={32} value={draft??value} className={className}
    onFocus={human} onChange={e=>{human();edit(e.target.value)}}
    onBlur={()=>{if(draft!==undefined)finish(draft)}}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}
      if(e.key==='Escape'){edit(undefined);e.currentTarget.value=value}}}/>
}

// Keep the match or the computed cell visible inside its table. Avoid scrolling
// the surrounding page away from the explanation or transport controls.
function useTableFocus(selector:string,revision:string){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=ref.current
    const target=box?.querySelector<HTMLElement>(selector)
    if(!box||!target)return
    const r=target.getBoundingClientRect(),viewport=box.getBoundingClientRect()
    const header=box.querySelector('thead')?.offsetHeight??0
    if(r.top<viewport.top+header||r.bottom>viewport.bottom)
      box.scrollTop+=r.top-viewport.top-header-6
    if(r.right>viewport.right||r.left<viewport.left)box.scrollLeft+=r.right-viewport.right+12
  },[selector,revision])
  return ref
}

function DatabaseApp({s,room}:Desk){
  const {t}=useLanguage()
  const [order,sort]=useState<'asc'|'desc'|null>(null)
  const list=[...s.source.orders]
  if(order)list.sort((a,b)=>(order==='asc'?1:-1)*(a.amount-b.amount))
  else if(s.round==='challenge')list.reverse()
  const search=s.steps.includes('lookup')
  const match=selected(s)
  const copied=s.steps.includes('price')
  const [inspecting,pick]=useState('')
  const [tree,toggle]=useState(true)
  const [sql,showSQL]=useState(false)
  const active=list.find(item=>item.code===inspecting)??(search?match:undefined)
  const titles=['code','request','invoice','vendor','amount']
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const focus=useTableFocus('tr[data-match=true] .db-amount',String(order)+search+s.query)
  return <div className="wk-db" data-tree={tree}>
    <div className="db-toolbar">
      <button title={t('Cây cơ sở dữ liệu','Database navigator')} onClick={()=>toggle(!tree)}><PanelLeft/></button>
      <Database/><b>Database</b><i className="db-separator"/><span className="db-live"/> finance
      <ChevronRight/>public<ChevronRight/><Table2/>orders
      <span className="db-readonly"><LockKeyhole/>{t('Chỉ đọc','Read only')}</span>
    </div>
    <aside className="db-tree">
      <header>Database Navigator</header>
      <details open><summary><Database/> finance <small>{s.source.source}</small></summary>
        <details open><summary><FolderOpen/> public</summary>
          <details open><summary><FolderOpen/> Tables</summary>
            <details open><summary className="current"><Table2/> orders</summary>
              {titles.map((col,i)=><div key={col}>{i===0?<KeyRound/>:i===4?<Hash/>:<Type/>}
                {col}<small>{i===4?'int8':'varchar'}</small></div>)}
            </details>
          </details>
        </details>
      </details>
      <div className="db-source"><Database/> {s.source.source} · {s.source.revision.slice(0,8)}</div>
    </aside>
    <section className="db-editor">
      <div className="db-tabs"><span><Table2/>orders</span><b><TableProperties/>{t('Dữ liệu','Data')}</b>
        <button aria-pressed={sql} onClick={()=>{pause();showSQL(!sql)}}><CodeXml/>SQL</button>
        <small>{list.length} {t('bản ghi','records')}</small></div>
      {sql&&<pre><b>SELECT</b> code, request, invoice, vendor, amount <b>FROM</b> public.orders{s.query&&<> <b>WHERE</b> code = '{s.query}'</>};</pre>}
      <div className="wk-search">
        <label><ListFilter/><code>code =</code><Entry s={s} room={room} op="search" name={t('Tìm mã PO','Search PO')} value={s.query}
          placeholder={t('Nhập mã PO','Enter PO number')}/></label>
        <Cmd s={s} room={room} op="search"><ClipboardPaste/>{label('search',t)}</Cmd>
        <Cmd s={s} room={room} op="lookup"><Play fill="currentColor"/>{label('lookup',t)}</Cmd>
      </div>
      <div ref={focus} className="wk-scroll">
        <table aria-label={t('Đơn mua hàng','Purchase orders')}><thead><tr><th>#</th>
          {titles.slice(0,4).map((col,i)=><th key={col}>{i===0?<KeyRound/>:<Type/>}{col}</th>)}
          <th><button onClick={()=>{pause();sort(order==='desc'?'asc':'desc')}}><Hash/>amount (VND) {order==='asc'?<ArrowUp/>:<ArrowDown/>}</button></th>
        </tr></thead><tbody>{list.map((item,i)=>{
          const found=search&&item.code===s.query
          return <tr key={item.code} data-match={found} data-picked={inspecting===item.code}
            onClick={e=>{if(!(e.target as HTMLElement).closest('button,.wk-copy')){pause();pick(item.code)}}}>
            <th>{i+1}</th><td><button>{item.code}</button></td><td>{item.request}</td><td>{item.invoice}</td><td>{vendor(item.vendor)}</td>
            <td className="db-amount">{found?<><Copyable room={room} data={String(item.amount)} op="price">{money(item.amount)}</Copyable>
              <Cmd s={s} room={room} op="price" title={label('price',t)}>{copied?<Check/>:<Copy/>}
                <span>{copied?t('Đã sao chép','Copied'):t('Sao chép','Copy')}</span></Cmd></>:money(item.amount)}</td>
          </tr>
        })}</tbody></table>
      </div>
      <div className="db-results">
        <div><b><TableProperties/>{t('Chi tiết dòng','Record')}</b><small>{active?.code??'orders'}</small></div>
        {active?<dl>{Object.entries({code:active.code,request:active.request,vendor:vendor(active.vendor),amount:money(active.amount)+' ₫'})
          .map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>:
          <p>{search?t('Không tìm thấy mã ','No match for ')+s.query:t('Chọn một dòng để xem chi tiết.','Select a row to view record details.')}</p>}
      </div>
      <div className="db-status"><span className="db-live"/>{t('Đã kết nối','Connected')} · {s.source.source}
        <span>{search?(match?'1':'0')+' / ':''}{list.length} {t('dòng','rows')}</span><span>UTF-8</span></div>
    </section>
  </div>
}

function Value({value}:{value:number}){
  return <span className={'wk-result '+(value===0?'good':'flag')}>{signed(value)}</span>
}
function Tag({amount}:{amount:number}){
  const {t}=useLanguage()
  return <span className={'wk-tag '+(amount===0?'good':'flag')}>{amount===0?t('Khớp','Match'):t('Kiểm tra','Review')}</span>
}
function Sheets({s,room}:Desk){
  const {t}=useLanguage()
  const n=s.rows.length+2
  const op=next(s)
  const active=s.status!=='finished'
  const activeCol=op&&isField(op)?'ABCD'[fields.indexOf(op)]:'E'
  const rule=sign(s)
  const diff=delta(s)
  const focus=useTableFocus(active?'.wk-current .wk-result':'tr[data-saved]:not(:has(+ [data-saved])) .wk-result',String(diff)+n)
  const headers=fields.map(f=>label(f,t)).concat([t('Chênh lệch','Difference'),t('Trạng thái','Status')])
  const [scale,zoom]=useState(100)
  const [size,resize]=useState(11)
  const [bold,weight]=useState(false),[italic,slant]=useState(false),[underlined,underline]=useState(false)
  const [starred,star]=useState(false),[grid,lines]=useState(true)
  const [font,choose]=useState('Arial')
  const [menu,display]=useState('')
  const [highlight,paint]=useState(false)
  const [title,rename]=useState(t('Đối soát hóa đơn tháng 12','December invoice reconciliation'))
  const width=[45,148,137,167,167,148,142,110,110,110,110,110,110,110,110,110,110]
  const empty=Array.from({length:10},(_,i)=><td key={i}/>)
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const goTo=(id:string)=>document.querySelector<HTMLInputElement>('.wk-grid [data-entry="'+id+'"]')?.focus()
  const menus:[string,[string,()=>void][]][]=[
    [t('Tệp','File'),[[t('Đổi tên','Rename'),()=>document.querySelector<HTMLInputElement>('.sheet-name')?.select()],
      [t('Đánh dấu sao','Star file'),()=>star(!starred)]]],
    [t('Chỉnh sửa','Edit'),[[t('Sửa công thức','Edit formula'),()=>goTo('rule')],
      [t('Đến dòng nhập','Go to input row'),()=>goTo('invoice')]]],
    [t('Xem','View'),[[t('Đường lưới','Gridlines'),()=>lines(!grid)],['100%',()=>zoom(100)]]],
    [t('Định dạng','Format'),[[t('In đậm','Bold'),()=>weight(!bold)],[t('In nghiêng','Italic'),()=>slant(!italic)],
      [t('Gạch chân','Underline'),()=>underline(!underlined)]]],
    [t('Dữ liệu','Data'),[[t('Hiện giá trị PO','View PO values'),()=>room.perform('database')],
      [t('Xem hóa đơn','View invoice'),()=>room.perform('messages')]]]
  ]
  const headings=[...'ABCDEFGHIJKLMNOP']
  return <div className="wk-grid">
    <div className="sheet-top">
      <FileSpreadsheet/>
      <div className="sheet-document">
        <div><input className="sheet-name" aria-label={t('Tên bảng tính','File name')} onFocus={pause} value={title} maxLength={64}
          onChange={e=>rename(e.target.value)}/>
          <button title={t('Đánh dấu sao','Star file')} aria-pressed={starred} onClick={()=>star(!starred)}>
            <Star fill={starred?'#fabc04':'none'}/></button></div>
        <nav onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))display('')}}
          onKeyDown={e=>{if(e.key==='Escape')display('')}}>
          {menus.map(([name,items])=><div key={name}>
            <button aria-expanded={menu===name} onClick={()=>{pause();display(menu===name?'':name)}}>{name}</button>
            {menu===name&&<div>{items.map(([text,action])=><button key={text} onClick={()=>{display('');action()}}>{text}</button>)}</div>}
          </div>)}
        </nav>
      </div>
      <Cmd s={s} room={room} op="save" style="sheet-save"><Check/>{label('save',t)}</Cmd>
      <i className="msg-avatar self">AN</i>
    </div>
    <div className="sheet-tools">
      <button title={t('Đến dòng nhập','Go to input row')} onClick={()=>goTo('invoice')}><Search/></button>
      <span/>
      <select aria-label={t('Thu phóng','Zoom')} value={scale} onChange={e=>zoom(+e.target.value)}>
        {[80,90,100,110,125,150].map(v=><option key={v} value={v}>{v}%</option>)}
      </select>
      <span/>
      <select aria-label={t('Phông chữ','Font')} value={font} onChange={e=>choose(e.target.value)}>
        {['Arial','Verdana','Georgia','monospace'].map(v=><option key={v}>{v}</option>)}
      </select>
      <span/>
      <button title={t('Giảm cỡ chữ','Decrease font size')} disabled={size<=8} onClick={()=>resize(size-1)}>−</button>
      <output>{size}</output>
      <button title={t('Tăng cỡ chữ','Increase font size')} disabled={size>=17} onClick={()=>resize(size+1)}>+</button>
      <span/>
      <button title={t('In đậm','Bold')} aria-pressed={bold} onClick={()=>weight(!bold)}><Bold/></button>
      <button title={t('In nghiêng','Italic')} aria-pressed={italic} onClick={()=>slant(!italic)}><Italic/></button>
      <button title={t('Gạch chân','Underline')} aria-pressed={underlined} onClick={()=>underline(!underlined)}><Underline/></button>
      <button title={t('Tô màu','Highlight')} aria-pressed={highlight} onClick={()=>paint(!highlight)}><PaintBucket/></button>
      <span/>
      <button title={t('Đường lưới','Gridlines')} aria-pressed={grid} onClick={()=>lines(!grid)}><Grid3X3/></button>
      <span/>
      <button title={t('Sửa công thức','Edit formula')} onClick={()=>goTo('rule')}><Sigma/></button>
      <small>VND</small>
    </div>
    <div className="wk-formula">
      <button onClick={()=>goTo(op&&isField(op)?op:'rule')}>{active?activeCol+n:'E'+(n-1)}<ChevronDown/></button>
      <i>ƒx</i>
      <Entry op="rule" s={s} room={room} name={t('Công thức','Formula')}
        value={rule?(active?formula(s,rule):formula({...s,rows:s.rows.slice(1)},rule)):''}
        placeholder={'=C'+n+'-D'+n}/>
      <Cmd s={s} room={room} op="forward" style={rule==='forward'?'wk-chosen':''}>{label('forward',t)}</Cmd>
      <Cmd s={s} room={room} op="reverse" style={rule==='reverse'?'wk-chosen':''}>{label('reverse',t)}</Cmd>
    </div>
    <div ref={focus} className="wk-scroll" tabIndex={0} data-lines={grid} data-paint={highlight}>
      <table aria-label={t('Bảng đối soát','Reconciliation ledger')} style={{zoom:scale/100,width:width.reduce((a,b)=>a+b),
        fontFamily:font,fontSize:size+'pt',fontStyle:italic?'italic':undefined,fontWeight:bold?700:400,
        textDecoration:underlined?'underline':undefined}}>
        <colgroup>{width.map((w,i)=><col key={i} style={{width:w}}/>)}</colgroup>
        <thead><tr><th></th>{headings.map(c=><th data-here={c===activeCol} key={c}>{c}</th>)}</tr>
        <tr><th>1</th>{headers.map(h=><th key={h}>{h}</th>)}{empty}</tr>
      </thead><tbody>
        {s.rows.map(({row:r,fingerprint},i)=><tr key={r.invoice} data-saved={r.invoice} title={fingerprint.slice(0,12)}>
          <th>{i+2}</th><td>{r.invoice}</td><td>{r.code}</td><td>{money(r.billed)}</td><td>{money(r.amount)}</td>
          <td><Value value={r.delta}/></td><td><Tag amount={r.delta}/></td>{empty}</tr>)}
        {active&&<tr className="wk-current">
          <th>{n}</th>{fields.map((f,i)=><td key={f} className={op===f?'wk-focus':''}>
            <Entry room={room} s={s} op={f} name={'ABCD'[i]+n+' · '+headers[i]}
              value={s.cells[f]===undefined?'':i<2?s.cells[f]!:money(Number(s.cells[f]))}/>
            <Cmd room={room} s={s} title={t('Điền ','Fill ')+'ABCD'[i]+n} op={f} style="wk-cell">
              <ClipboardPaste/><span className="wk-sr">{t('Điền ','Fill ')+'ABCD'[i]+n}</span></Cmd>
          </td>)}
          <td className={op==='forward'||op==='reverse'?'wk-focus':''}>{diff!==undefined&&<Value value={diff}/>}</td>
          <td>{diff!==undefined&&<Tag amount={diff}/>}</td>{empty}
        </tr>}
        {Array.from({length:Math.max(10,38-s.rows.length)},(_,i)=><tr key={i}>
          <th>{i+n+Number(active)}</th>{headings.map(h=><td key={h}/>)}</tr>)}
      </tbody></table>
    </div>
    <div className="wk-sheetbar">
      <button title={t('Đến dòng đầu','Go to first row')} onClick={()=>focus.current?.scrollTo(0,0)}><Menu/></button>
      <button aria-current="true" onClick={()=>focus.current?.scrollTo(0,0)}>{t('Đối soát','Reconciliation')}</button>
      {!room.pane&&<button onClick={()=>room.perform('database')}>{t('Đơn mua','Purchase orders')}<ArrowUpRight/></button>}
      <span>{s.rows.length} {t('dòng đã ghi','rows saved')}</span>
    </div>
  </div>
}
export function AppBody({s,room,app}:Desk&{app:App}){
  if(app==='messages')return <Messages s={s} room={room}/>
  if(app==='database')return <DatabaseApp s={s} room={room}/>
  return <Sheets s={s} room={room}/>
}
