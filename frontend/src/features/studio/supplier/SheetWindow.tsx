import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import {
  ArrowUpRight, Bold, Check, ChevronDown, FileSpreadsheet, Grid3X3, Italic,
  Link2, Menu, PaintBucket, Search, Sigma, Star, Underline,
} from 'lucide-react'
import { useLanguage } from '../language'
import { scheduleZone } from '../scheduleDays'
import { sheetOrigin } from '../origins'
import { sampleSheetEnabled } from '../deployment'
import type { Row, Tracker } from './types'
import './sheetWindow.css'

// Open a separate browser window on a user gesture. Preserve normal link
// behaviour for modifier keys, mobile browsers and blocked popups.
function popOut(event:MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || window.innerWidth<700) return
  const popup = window.open('about:blank','_blank','popup,width=1320,height=820,resizable=yes,scrollbars=yes')
  if (!popup) return
  popup.opener = null
  popup.location.replace(event.currentTarget.href)
  event.preventDefault()
}

type Props = {
  state:Pick<Tracker,'rows'|'at'>
  label:string
  sample?:boolean
  sources:(row:Row)=>ReactNode
}
const columns = 'ABCDEFG'
const flags = ['bold','italic','underline','highlight','grid'] as const
type Flag = typeof flags[number]

export function SheetWindow({state,label,sample,sources}:Props) {
  const {t,vi,language} = useLanguage()
  const [query,search] = useState('')
  const [filter,choose] = useState('all')
  const [selected,inspect] = useState('')
  const [cell,select] = useState('A1')
  const [menu,show] = useState('')
  const [starred,star] = useState(false)
  const [scale,zoom] = useState(100)
  const [size,resize] = useState(10)
  const [font,change] = useState('Arial')
  const [style,set] = useState({bold:false,italic:false,underline:false,highlight:false,grid:true})
  const [total,sum] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const toggle = (key:Flag)=>set({...style,[key]:!style[key]})
  const ready = state.rows.filter(r=>r.ready).length
  const visible = state.rows.filter(r=>(filter === 'all' || r.ready === (filter === 'ready')) &&
    [r.id,r.contract,r.supplier,r.owner,r.status,r.risk].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  const labels = [t('Nhà cung cấp','Supplier'),t('Hợp đồng','Contract'),t('Rủi ro','Risk'),t('Chờ','Waiting'),
    t('Phụ trách','Owner'),t('Trạng thái','Status'),t('Nguồn','Sources')]
  const tabs = [['all',t('Tất cả','All'),state.rows.length],['ready','Ready to sign',ready],['waiting',t('Chờ xử lý','Follow up'),state.rows.length-ready]] as const
  const actions = [t('In đậm','Bold'),t('In nghiêng','Italic'),t('Gạch chân','Underline'),t('Tô màu','Highlight'),t('Đường lưới','Gridlines')]
  const icons = [Bold,Italic,Underline,PaintBucket,Grid3X3]
  const title = t('Theo dõi nhà cung cấp','Supplier status')
  const sampleName = t('Mở bảng mẫu trong cửa sổ mới','Open sample sheet in new window')
  const sampleLink = '/supplier-status-test'
  const workspace = sheetOrigin + '/sheet-test?lang=' + language
  const workspaceName = t('Mở Sheets trên máy chủ thử nghiệm','Open Sheets on the test server')
  const row = visible[Number(cell.slice(1))-2]
  const value = (row ? [row.supplier,row.id+' · '+row.contract,row.risk,row.days,row.owner,row.status,
    row.sources.map(s=>s.id).join(', ')] : labels)[columns.indexOf(cell[0])]
  const reset = ()=>{select('A1');inspect('');sum(false);grid.current?.scrollTo(0,0)}
  function activate(id:string) {select(id);sum(false)}
  function goTo(id:string) {
    activate(id)
    grid.current?.querySelector('[data-cell="'+id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function navigate(event:KeyboardEvent<HTMLDivElement>) {
    if (event.currentTarget!==event.target) return
    const keys = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const dx = Number(event.key==='ArrowRight')-Number(event.key==='ArrowLeft')
    const dy = Number(event.key==='ArrowDown')-Number(event.key==='ArrowUp')
    const col = columns[columns.indexOf(cell[0])+dx]
    const n = Number(cell.slice(1))+dy
    if (col && n>=1 && n<=visible.length+1) goTo(col+n)
  }
  function selectCell(e:MouseEvent<HTMLTableElement>) {
    const td = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]')
    if (td?.dataset.cell) activate(td.dataset.cell)
  }
  const appearance:CSSProperties = {
    zoom:scale/100,fontFamily:font,fontSize:size+'pt',fontWeight:style.bold?700:400,
    fontStyle:style.italic?'italic':undefined,textDecoration:style.underline?'underline':undefined,
  }
  return <div className="sw-book">
    <div className="sheet-top">
      <FileSpreadsheet/>
      <div className="sheet-document">
        <div><h2>{title}</h2><button title={t('Đánh dấu sao','Star file')} aria-pressed={starred}
          onClick={()=>star(!starred)}><Star fill={starred?'#fabc04':'none'}/></button></div>
        <div className="sw-menus" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)) show('')}}
          onKeyDown={e=>{if(menu && e.key==='Escape'){e.preventDefault();show('')}}}>
          {([
            [t('Tệp','File'),<>
              {sampleSheetEnabled && <a href={sampleLink} onClick={popOut} target="_blank" rel="noopener noreferrer">{sampleName}<ArrowUpRight/></a>}
              {sampleSheetEnabled && <a href={workspace} onClick={popOut} target="_blank" rel="noopener noreferrer">ATOMS Workspace · Test<ArrowUpRight/></a>}
              <button onClick={()=>star(!starred)}>{t('Đánh dấu sao','Star file')}</button>
            </>],
            [t('Xem','View'),<><button onClick={()=>zoom(100)}>100%</button><button onClick={()=>toggle('grid')}>{actions[4]}</button></>],
            [t('Định dạng','Format'),<>{flags.slice(0,4).map((key,i)=><button key={key} onClick={()=>toggle(key)}>{actions[i]}</button>)}</>],
            [t('Dữ liệu','Data'),<>{tabs.map(([key,text])=><button key={key} onClick={()=>{choose(key);reset()}}>{text}</button>)}</>],
          ] as const).map(([name,items])=><div key={name}>
            <button aria-expanded={menu===name} onClick={()=>show(menu===name?'':name)}>{name}</button>
            {menu===name&&<div onClick={()=>show('')}>{items}</div>}
          </div>)}
        </div>
      </div>
      <small>{new Date(state.at).toLocaleString(vi?'vi-VN':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:scheduleZone})} HKT · {label}</small>
      {sampleSheetEnabled && <a className="sd-sample-link" href={sample?workspace:sampleLink} onClick={popOut}
        target="_blank" rel="noopener noreferrer" title={sample?workspaceName:sampleName}
        aria-label={sample?workspaceName:sampleName}><ArrowUpRight/></a>}
    </div>
    <div className="sheet-tools">
      <label><Search/><input type="search" aria-label={t('Tìm hồ sơ','Search records')}
        placeholder={t('Tìm hồ sơ','Search records')} value={query} onChange={e=>{search(e.target.value);reset()}}/></label>
      <span/>
      <select aria-label={t('Thu phóng','Zoom')} value={scale} onChange={e=>zoom(+e.target.value)}>
        {[80,90,100,110,125,150].map(v=><option key={v} value={v}>{v}%</option>)}
      </select>
      <span/>
      <select aria-label={t('Phông chữ','Font')} value={font} onChange={e=>change(e.target.value)}>
        {['Arial','Verdana','Georgia','monospace'].map(v=><option key={v}>{v}</option>)}
      </select>
      <span/>
      <button title={t('Giảm cỡ chữ','Decrease font size')} disabled={size<=8} onClick={()=>resize(size-1)}>−</button>
      <output>{size}</output>
      <button title={t('Tăng cỡ chữ','Increase font size')} disabled={size>=17} onClick={()=>resize(size+1)}>+</button>
      <span/>
      {flags.map((key,i)=>{
        const Icon=icons[i]
        return <button key={key} title={actions[i]} aria-pressed={style[key]} onClick={()=>toggle(key)}><Icon/></button>
      })}
      <span/>
      <button title={t('Tổng ngày chờ','Total waiting days')} disabled={!visible.length} aria-pressed={total} onClick={()=>sum(!total)}><Sigma/></button>
    </div>
    <div className="wk-formula">
      <label>{cell}<ChevronDown/>
        <select aria-label={t('Đến ô','Go to cell')} value={cell} onChange={e=>goTo(e.target.value)}>
          {Array.from({length:visible.length+1},(_,i)=>[...columns].map(c=><option key={c+i}>{c}{i+1}</option>))}
        </select>
      </label>
      <span>ƒx</span><input readOnly aria-label={t('Giá trị ô','Cell value')}
        value={total?'=SUM(D2:D'+(visible.length+1)+')   →   '+visible.reduce((n,item)=>n+item.days,0):value}/>
    </div>
    <div className="sd-grid" ref={grid} tabIndex={0} onKeyDown={navigate} data-lines={style.grid} data-highlight={style.highlight}>
      <table aria-label={title} style={appearance} onClick={selectCell}>
        <thead><tr><th/>{[...columns].map(c=><th key={c} data-here={cell[0]===c}>{c}</th>)}</tr>
          <tr><th>1</th>{labels.map((text,i)=><th key={text} data-cell={columns[i]+'1'} data-focus={cell===columns[i]+'1'}>{text}</th>)}</tr>
        </thead>
        <tbody>
          {visible.map((r,i)=>{
            const expanded = selected === r.id
            const toggle = ()=>inspect(expanded?'':r.id)
            const field = (c:string)=>({'data-cell':c+(i+2),'data-focus':cell===c+(i+2)})
            return <SheetRow key={r.id} expanded={expanded} detail={expanded&&sources(r)}>
              <td>{i+2}</td>
              <td {...field('A')}><button onClick={toggle} aria-expanded={expanded}><b>{r.supplier}</b>
                <small data-inactive={!r.active}>{r.active?t('Hoạt động','Active'):t('Ngừng hoạt động','Inactive')}</small></button></td>
              <td {...field('B')}><a href={r.sources[0].url} target="_blank" rel="noopener noreferrer">{r.id}<ArrowUpRight/></a><small>{r.contract}</small></td>
              <td {...field('C')}>{r.risk}</td><td {...field('D')} data-aged={r.days>=30}>{r.days}{t(' ngày','d')}</td><td {...field('E')}>{r.owner}</td>
              <td {...field('F')}><span className="sd-tag" data-tone={r.ready?'green':r.status==='On hold'?'red':'orange'}>{r.ready&&<Check/>}{r.status}</span></td>
              <td {...field('G')}><button aria-label={t('Nguồn của ','Sources for ')+r.id} aria-expanded={expanded} onClick={toggle}><Link2/>{r.sources.length}</button></td>
            </SheetRow>
          })}
        </tbody>
      </table>
      {!visible.length && <p className="sd-empty">{t('Không tìm thấy hồ sơ.','No matching contracts.')}</p>}
    </div>
    <div className="wk-sheetbar">
      <button title={t('Đến dòng đầu','Go to first row')} onClick={reset}><Menu/></button>
      {tabs.map(([key,text,count])=><button key={key} aria-pressed={filter===key} onClick={()=>{choose(key);reset()}}>{text} <b>{count}</b></button>)}
      <span>{visible.length} {t('dòng','rows')} · 7 {t('cột','columns')}</span>
    </div>
  </div>
}

function SheetRow({children,expanded,detail}:{children:ReactNode; expanded:boolean; detail:ReactNode}) {
  return <>
    <tr data-expanded={expanded}>{children}</tr>
    {expanded && <tr><td colSpan={8}>{detail}</td></tr>}
  </>
}
