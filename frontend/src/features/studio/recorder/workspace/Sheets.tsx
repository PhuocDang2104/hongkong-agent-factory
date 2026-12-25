import {memo,useMemo,useRef,useState,type ClipboardEvent,type KeyboardEvent} from 'react'
import {ArrowUpRight,Check,ChevronDown,ClipboardPaste,FileSpreadsheet,Bold,Grid3X3,PaintBucket,Sigma,Italic,Menu,
  Search,Star,Underline,Undo2,Redo2} from 'lucide-react'
import {useLanguage} from '../../language'
import {fields,freeMode,isField,money,next,recorded,sign,signed,type Field} from './model'
import {label} from './story'
import {Cmd,type Desk,useTableFocus} from './Controls'
import {address,calculate,columns,maxText,pasteBlock,rowCount,type Cells} from './formula'

const headings=[...columns]
const width=[45,148,137,167,167,148,142,...Array<number>(10).fill(110)]
type Edit={key:string;raw:string}
type HistoryItem={before:Cells;after:Cells}
type LineProps=Desk & {
  row:number;raw:Cells;read:ReturnType<typeof calculate>;selection:string;edit?:Edit;guideRow:boolean
  select:(id:string)=>void;change:(edit:Edit)=>void;commit:()=>void
  keydown:(event:KeyboardEvent<HTMLInputElement>,cell:string)=>void
  paste:(event:ClipboardEvent<HTMLInputElement>,cell:string)=>void
}
function shown(value:string|number,ledger:boolean,row:number,index:number){
  if(typeof value==='number'&&ledger&&row>1){
    if(index===2||index===3)return money(value)
    if(index===4)return signed(value)
  }
  return String(value)
}

// Only re-render the focused row during typing. Committed changes recalculate all references.
const Line=memo(function Line({s,room,row,raw,read,selection,edit,guideRow,select,change,commit,keydown,paste}:LineProps){
  const {t}=useLanguage()
  const ledger=s.work.sheet==='ledger'
  const receipt=ledger?recorded(s,row):undefined
  const saved=receipt&&!receipt.changed
  const diff=read('E'+row)
  const status=ledger&&row>1&&typeof diff==='number'&&!!raw['E'+row]
  return <tr className={guideRow?'wk-current':''} data-saved={saved?receipt.verified.row.invoice:undefined}
    data-modified={receipt?.changed||undefined} title={saved?receipt.verified.fingerprint.slice(0,12):undefined}>
    <th>{row}</th>
    {headings.map((letter,i)=>{
      const id=letter+row
      const input=raw[id]??''
      const field:Field|undefined=guideRow&&i<4?fields[i]:undefined
      const active=selection===id
      const editing=edit?.key===id
      const value=read(id)
      const result=shown(value,ledger,row,i)
      const tag=ledger&&i===5&&!input&&(status||receipt?.changed)
      const flag=receipt?.changed?t('Đã sửa','Changed'):diff===0?t('Khớp','Match'):t('Kiểm tra','Review')
      const name=field?id+' · '+label(field,t):id
      return <td key={id} data-id={id} className={(active?'wk-focus ':'')+(typeof value==='number'?'wk-number ':'')+
        (ledger&&row===1&&i<6?'wk-heading ':'')+(result.startsWith('#')?'wk-error':'')}>
        <input data-cell={id} data-entry={field} aria-label={name} autoComplete="off" spellCheck="false" maxLength={maxText}
          value={editing?edit.raw:tag?'':result}
          onFocus={e=>{select(id);e.target.select()}}
          onChange={e=>change({key:id,raw:e.target.value})} onBlur={commit}
          onKeyDown={e=>keydown(e,id)} onPaste={e=>paste(e,id)}/>
        {!editing&&tag&&<span className={'wk-tag '+(diff===0&&!receipt?.changed?'good':'flag')}>{flag}</span>}
        {!editing&&ledger&&i===4&&result&&<span className="wk-sr wk-result">{result}</span>}
        {field&&<Cmd room={room} s={s} title={t('Điền ','Fill ')+id} op={field} style="wk-cell">
          <ClipboardPaste/><span className="wk-sr">{t('Điền ','Fill ')+id}</span></Cmd>}
      </td>
    })}
  </tr>
},(a,b)=>a.s===b.s&&a.raw===b.raw&&a.selection===b.selection&&a.edit===b.edit&&a.guideRow===b.guideRow)

export function Sheets({s,room}:Desk){
  return <Workbook s={s} room={room} key={s.work.sheet}/>
}
function Workbook({s,room}:Desk){
  const {t,language}=useLanguage()
  const sheet=s.work.sheet
  const ledger=sheet==='ledger'
  const target=!freeMode(s)&&ledger
  const n=s.line
  const active=target&&s.status!=='finished'
  const op=next(s)
  const rule=sign(s)
  const defaults=[...fields.map(f=>label(f,t)),t('Chênh lệch','Difference'),t('Trạng thái','Status')]
  const cells=s.work[sheet]
  const raw=useMemo(()=>ledger?{...Object.fromEntries(defaults.map((h,i)=>[columns[i]+'1',h])),...cells}:cells,
    [ledger,cells,language])
  const read=useMemo(()=>calculate(raw),[raw])
  const result=ledger&&s.demo==='complete'
  const suggested=target||result?(op&&isField(op)?columns[fields.indexOf(op)]:'E')+n:'A1'
  const [choice,chooseCell]=useState<{key:string;step:number}>()
  const [draft,setDraft]=useState<Edit>()
  const [problem,notify]=useState(false)
  const history=useRef<{past:HistoryItem[];future:HistoryItem[]}>({past:[],future:[]})
  const selected=draft?.key??(choice?.step===s.steps.length?choice.key:suggested)
  const activeCol=selected[0]
  const focus=useTableFocus(result||target&&(!active||op==='save')?'[data-id="E'+n+'"]':'[data-none]',String(n)+op+s.status)
  const send=(values:Cells)=>room.work({type:'cells',sheet,values})
  function put(values:Cells){
    const before:Cells={},after:Cells={}
    for(const [key,v] of Object.entries(values)){
      const previous=raw[key]??''
      if(previous===v)continue
      before[key]=previous
      after[key]=v
    }
    if(!Object.keys(after).length)return
    history.current={past:[...history.current.past.slice(-39),{before,after}],future:[]}
    send(after);notify(false)
  }
  function undo(redo:boolean){
    const {past,future}=history.current
    const from=redo?future:past,item=from.at(-1)
    if(!item)return
    const expected=redo?item.before:item.after
    if(!Object.keys(expected).every(k=>(raw[k]??'')===expected[k]))return
    from.pop();(redo?past:future).push(item)
    send(redo?item.after:item.before)
  }
  function select(key:string){
    if(s.control==='play')room.send({kind:'control',value:'manual'})
    chooseCell({key,step:s.steps.length})
    setDraft({key,raw:raw[key]??''})
  }
  function commit(){
    if(draft)put({[draft.key]:draft.raw})
    setDraft(undefined)
  }
  function keydown(event:KeyboardEvent<HTMLInputElement>,cell:string){
    if(event.nativeEvent.isComposing)return
    if(event.key==='Escape'){
      event.preventDefault()
      setDraft(undefined)
      requestAnimationFrame(()=>event.target instanceof HTMLElement&&event.target.blur())
    }else if(event.key==='Enter'){
      event.preventDefault();event.currentTarget.blur()
    }else if(event.key==='Tab'||event.key==='ArrowUp'||event.key==='ArrowDown'){
      const [x,y]=address(cell)
      const dx=event.key==='Tab'?(event.shiftKey?-1:1):0
      const dy=event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0
      const node=focus.current?.querySelector<HTMLInputElement>('[data-cell="'+columns[x+dx]+(y+dy)+'"]')
      if(node){event.preventDefault();node.focus()}
    }else if((event.ctrlKey||event.metaKey)&&['z','y'].includes(event.key.toLowerCase())&&draft?.raw===(raw[cell]??'')){
      event.preventDefault();event.currentTarget.blur();undo(event.shiftKey||event.key.toLowerCase()==='y')
    }
  }
  function paste(event:ClipboardEvent<HTMLInputElement>,cell:string){
    const text=event.clipboardData.getData('text/plain')
    if(!/[\r\n\t]/.test(text))return
    event.preventDefault()
    try{put(pasteBlock(cell,text));setDraft(undefined)}
    catch{notify(true)}
  }
  const [scale,zoom]=useState(100)
  const [size,resize]=useState(11)
  const [bold,weight]=useState(false),[italic,slant]=useState(false),[underlined,underline]=useState(false)
  const [starred,star]=useState(false),[grid,lines]=useState(true)
  const [font,choose]=useState('Arial')
  const [menu,display]=useState('')
  const [highlight,paint]=useState(false)
  const [name,rename]=useState<string>()
  const title=name??(s.work.title||(ledger?t('Đối soát hóa đơn tháng 12','December invoice reconciliation'):t('Bảng tính của tôi','My workbook')))
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const goTo=(id:string)=>{
    const selector=id==='rule'?'[data-entry=rule]':'[data-cell="'+(target?'A'+n:selected)+'"]'
    document.querySelector<HTMLInputElement>('.wk-grid '+selector)?.focus()
  }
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
  return <div className="wk-grid">
    <div className="sheet-top">
      <FileSpreadsheet/>
      <div className="sheet-document">
        <div><input className="sheet-name" aria-label={t('Tên bảng tính','File name')} onFocus={pause} value={title} maxLength={64}
          onChange={e=>rename(e.target.value)} onBlur={()=>{if(name!==undefined)room.work({type:'title',value:name.trim()});rename(undefined)}}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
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
      {target?<Cmd s={s} room={room} op="save" style="sheet-save"><Check/>{label('save',t)}</Cmd>:<small className="wk-local">{s.teaching?t('Bảng thực hành','Practice sheet'):t('Tự lưu trong phiên','Autosaved in session')}</small>}
      <i className="msg-avatar self">AN</i>
    </div>
    <div className="sheet-tools">
      <button title={t('Hoàn tác','Undo')} onClick={()=>undo(false)} disabled={!history.current.past.length}><Undo2/></button>
      <button title={t('Làm lại','Redo')} onClick={()=>undo(true)} disabled={!history.current.future.length}><Redo2/></button>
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
      <button onClick={()=>focus.current?.querySelector<HTMLInputElement>('[data-cell="'+selected+'"]')?.focus()}>
        {selected}<ChevronDown/></button><i>ƒx</i>
      <input aria-label={t('Công thức','Formula')} data-entry="rule" autoComplete="off" spellCheck={false}
        maxLength={maxText} value={draft?.raw??raw[selected]??''}
        placeholder={target?'=C'+n+'-D'+n:t('Nhập giá trị hoặc công thức, ví dụ =SUM(A1:A5)','Value or formula, e.g. =SUM(A1:A5)')}
        onFocus={e=>{select(selected);e.target.select()}} onBlur={commit}
        onKeyDown={e=>keydown(e,selected)} onChange={e=>setDraft({key:selected,raw:e.target.value})}/>
      {target&&<>
        <Cmd s={s} room={room} op="forward" style={rule==='forward'?'wk-chosen':''}>{label('forward',t)}</Cmd>
        <Cmd s={s} room={room} op="reverse" style={rule==='reverse'?'wk-chosen':''}>{label('reverse',t)}</Cmd>
      </>}
    </div>
    {problem&&<button className="wk-warn" role="alert" onClick={()=>notify(false)}>
      {t('Không thể dán ngoài A1:P100 hoặc quá 512 ký tự mỗi ô.','Paste within A1:P100, up to 512 characters per cell.')}</button>}
    <div ref={focus} className="wk-scroll" tabIndex={0} data-lines={grid} data-paint={highlight}>
      <table aria-label={ledger?t('Bảng đối soát','Reconciliation ledger'):'Sheet1'} className="wk-cells"
        style={{zoom:scale/100,width:width.reduce((a,b)=>a+b),fontFamily:font,fontSize:size+'pt',
          fontStyle:italic?'italic':undefined,fontWeight:bold?700:400,textDecoration:underlined?'underline':undefined}}>
        <colgroup>{width.map((w,i)=><col key={i} style={{width:w}}/>)}</colgroup>
        <thead><tr><th></th>{headings.map(c=><th data-here={c===activeCol} key={c}>{c}</th>)}</tr></thead>
        <tbody>{Array.from({length:rowCount},(_,i)=><Line key={i} row={i+1} raw={raw} read={read} s={s} room={room}
          guideRow={active&&i+1===n} selection={+selected.slice(1)===i+1?selected:''}
          edit={draft&&+draft.key.slice(1)===i+1?draft:undefined} select={select} change={setDraft}
          commit={commit} keydown={keydown} paste={paste}/>)}</tbody>
      </table>
    </div>
    <div className="wk-sheetbar">
      <button title={t('Đến dòng đầu','Go to first row')} onClick={()=>focus.current?.scrollTo(0,0)}><Menu/></button>
      <button aria-current={!ledger?'true':undefined} onClick={()=>room.work({type:'sheet',sheet:'blank'})}>Sheet1</button>
      <button aria-current={ledger?'true':undefined} onClick={()=>room.work({type:'sheet',sheet:'ledger'})}>{t('Đối soát','Reconciliation')}</button>
      {!room.pane&&<button onClick={()=>room.perform('database')}>{t('Đơn mua','Purchase orders')}<ArrowUpRight/></button>}
      <span>{ledger?s.rows.length+' '+t('dòng đã kiểm tra','verified rows'):t('100 dòng · 16 cột','100 rows · 16 columns')}</span>
    </div>
  </div>
}
