import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight, Check, CheckCircle2, ChevronRight, Copy, Download, Maximize2,
  MousePointerClick, Play, Puzzle, RefreshCcw, Square, Trash2, X} from 'lucide-react'
import {useLanguage} from '../../language'
import {recorderSession,request} from '../flow'
import type {BrowserLink,Feed,Recipe,Saved,Snapshot,Step} from './browserBridge'
import developerMode from './chrome/developer-mode-en.png'
import loadUnpacked from './chrome/load-unpacked-en.png'
import {DirectBrowser} from './DirectBrowser'
import './browser.css'

type Data={schema_id:string;snapshot:string;sample:boolean;columns:string[];rows:Record<string,string|number>[]}
type Resolved={recipe:Recipe;values:(string|null)[]}
const sources:Feed[]=['fixed','rest','sheets','excel','factory']

function DownloadLink({inline=false}:{inline?:boolean}){
  const {t}=useLanguage()
  return <a className={inline?'br-file':'br-download'} href="/downloads/atoms-recorder.zip" download="atoms-recorder.zip">
    {inline?t('Tải tệp ZIP','Download the ZIP file'):<><Download/>{t('Tải tiện ích ZIP','Download ZIP')}</>}</a>
}

const extensionsUrl='chrome://extensions'

function ExtensionsAddress(){
  const {t}=useLanguage()
  const [result,setResult]=useState<'idle'|'copied'|'manual'>('idle')
  useEffect(()=>{
    if(result!=='copied')return
    const timeout=window.setTimeout(()=>setResult('idle'),2000)
    return ()=>window.clearTimeout(timeout)
  },[result])
  async function copy(){
    try{
      await navigator.clipboard.writeText(extensionsUrl)
      setResult('copied')
    }catch{setResult('manual')}
  }
  return <div className="br-address">
    <div><code>{extensionsUrl}</code>
      <button type="button" onClick={copy} aria-live="polite">
        {result==='copied'?<><Check/>{t('Đã chép','Copied')}</>:<><Copy/>{t('Sao chép','Copy')}</>}
      </button>
    </div>
    {result==='manual'&&<p role="status">{t('Hãy chọn địa chỉ ở trên và sao chép thủ công.',
      'Select the address above and copy it manually.')}</p>}
  </div>
}

function ChromePreview({step}:{step:3|4}){
  const {t}=useLanguage()
  const preview=useRef<HTMLDialogElement>(null)
  const developer=step===3
  const name=developer?'Developer mode':'Load unpacked'
  const title=developer?t('Bật Developer mode ở góc trên bên phải','Turn on Developer mode at the top right'):
    t('Bấm Load unpacked ở góc trên bên trái','Click Load unpacked at the top left')
  const screenshot=<div className="br-shot" data-step={step}>
    <img className={developer?'br-developer':'br-unpacked'} src={developer?developerMode:loadUnpacked}
      width="464" height="56" alt={name}/>
    <svg viewBox="0 0 464 56" fill="none" aria-hidden="true">
      {developer?<rect x="305" y="8" width="153" height="40" rx="10"/>:
        <rect x="18" y="5" width="135" height="46" rx="23"/>}
    </svg>
  </div>
  return <figure className="br-preview" aria-label={name}>
    {screenshot}
    <button type="button" className="br-zoom" aria-label={t('Phóng to ảnh ','Enlarge ')+name}
      aria-haspopup="dialog" onClick={()=>preview.current?.showModal()}><Maximize2/></button>
    <dialog className="br-lightbox" aria-label={title} ref={preview}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}>
      <div className="br-expanded">
        <div><b>{title}</b>
          <button type="button" className="br-close" aria-label={t('Đóng ảnh','Close preview')}
            onClick={()=>preview.current?.close()}><X/></button>
        </div>
        {screenshot}
      </div>
    </dialog>
  </figure>
}

function BrowserInstall({link}:{link:BrowserLink}){
  const {t}=useLanguage()
  const [connection,setConnection]=useState<'idle'|'checking'|'missing'>('idle')
  const checking=connection==='checking'
  async function check(){
    setConnection('checking')
    await link.refresh()
    // A successful handshake replaces this guide with the recording controls.
    setConnection('missing')
  }
  return <section className="br-install">
    <h1>{t('Cài tiện ích ATOMS cho Chrome','Install the ATOMS Chrome extension')}</h1>
    <p>{t('Dùng Chrome trên máy tính và giữ nguyên tab này đến khi cài xong.',
      'Use Chrome on your computer and keep this tab open during setup.')}</p>
    <ol>
      <li>
        <DownloadLink inline/>{t(' và giải nén. Giữ lại thư mục để dùng ở bước 4.',
          ' and unzip it. Keep the folder for step 4.')}
      </li>
      <li>
        {t('Sao chép đường dẫn bên dưới. Mở tab mới, dán vào thanh địa chỉ rồi nhấn ',
          'Copy this address. In a new tab, paste it into the address bar and press ')}<strong>Enter</strong>.
        <ExtensionsAddress/>
      </li>
      <li>
        {t('Ở góc trên bên phải trang Tiện ích, bật ',
          'At the top right of the Extensions page, turn on ')}<strong>Developer mode</strong>.
        <ChromePreview step={3}/>
      </li>
      <li>
        {t('Ở góc trên bên trái, bấm ','At the top left, click ')}<strong>Load unpacked</strong>
        {t(' rồi chọn thư mục đã giải nén ở bước 1.',' and select the folder you unzipped in step 1.')}
        <ChromePreview step={4}/>
      </li>
      <li>
        {t('Trên thanh công cụ Chrome, bấm ','In the Chrome toolbar, click ')}
        <strong><Puzzle aria-hidden="true"/> {t('Tiện ích','Extensions')}</strong>
        {t(' rồi ghim ',' and pin ')}<strong>ATOMS Skill Recorder</strong>.
        <br/>{t('Quay lại tab này để kiểm tra kết nối.','Return to this tab to check the connection.')}
        <div className="br-check">
          <button type="button" disabled={checking} onClick={()=>void check()}>
            {checking?t('Đang kiểm tra…','Checking…'):t('Kiểm tra kết nối','Check connection')}</button>
          {connection==='idle'&&<Status link={link}/>}
        </div>
        {connection==='missing'&&<p className="br-retry" role="status">{t(
          'Chưa tìm thấy ATOMS. Hãy chọn thư mục chứa manifest.json và bật tiện ích trong cùng hồ sơ Chrome.',
          'ATOMS wasn’t found. Select the folder containing manifest.json and enable the extension in this Chrome profile.')}</p>}
      </li>
    </ol>
  </section>
}

function Status({link}:{link:BrowserLink}){
  const {t}=useLanguage()
  return <span className="br-status" data-connected={!!link.online} role="status">
    {link.online===undefined?t('Đang kiểm tra…','Checking…'):link.online?t('Đã kết nối tiện ích','Extension connected'):
      t('Chưa kết nối tiện ích','Extension not connected')}</span>
}

export function BrowserShortcut({link,open}:{link:BrowserLink;open:()=>void}){
  const {t}=useLanguage()
  return <div className="br-shortcut">
    <button className="lr-subtle" onClick={open}><Puzzle/><div>
      <b>{t('Agent trình duyệt','Browser agents')}</b><Status link={link}/></div><ChevronRight/></button>
    <div>{!link.online&&<DownloadLink/>}
      <button onClick={open}>{link.online?t('Ghi thao tác web','Record web actions'):t('Cách cài','How to install')}</button></div>
  </div>
}

function Steps({steps,columns=[],mapping={},bind,row}:{steps:Step[];columns?:string[];mapping?:Record<number,string>;
  bind?:(i:number,v:string)=>void;row?:Data['rows'][number]}){
  const {t}=useLanguage()
  const verbs={click:t('Bấm','Click'),fill:t('Điền','Fill'),select:t('Chọn','Select'),check:t('Đánh dấu','Check')}
  return <ol className="br-steps">{steps.map((step,i)=>{
    const column=step.column||mapping[i]
    const value=column?row?.[column]:step.value
    return <li key={i}>
      <div><small>{i+1}</small><div><b>{verbs[step.kind]} · {step.label}</b>
        {step.kind!=='click'&&<div className="br-value">{column&&<code>{column} → </code>}
          {step.kind==='check'?(value==='true'?t('Có','Yes'):t('Không','No')):String(value??'—')}</div>}</div></div>
      {bind&&columns.length>0&&['fill','select'].includes(step.kind)&&<select
        aria-label={t('Nguồn cho ','Source for ')+step.label} value={column||''} onChange={e=>bind(i,e.target.value)}>
        <option value="">{t('Giữ nguyên giá trị','Use recorded value')}</option>
        {columns.map(k=><option key={k} value={k}>{k}</option>)}
      </select>}
    </li>
  })}</ol>
}

type PickedRow={id:string;row:number;snapshot:string}
function RecipeEditor({link,steps,id,saved,last,remember}:{link:BrowserLink;steps:Step[];id:string;saved?:Saved;
  last?:PickedRow;remember:(item:PickedRow)=>void}){
  const {t}=useLanguage()
  const labels={fixed:t('Giữ nguyên dữ liệu mẫu','Recorded values'),rest:'REST JSON',sheets:'Google Sheets',
    excel:'Excel · Microsoft Graph',factory:t('Kết quả Factory đã áp dụng','Applied Factory result')}
  const [name,setName]=useState(saved?.name??t('Điền biểu mẫu','Fill out form'))
  const [source,pick]=useState<Feed>(saved?.recipe.source??'fixed')
  const [mapping,setBindings]=useState<Record<number,string>>({})
  const [row,choose]=useState(0)
  const initial=useRef(last)
  const [revision,reload]=useState(0)
  const [data,load]=useState<Data>()
  const [problem,fail]=useState('')
  const [working,work]=useState(false)
  const busy=working||link.busy
  useEffect(()=>{
    const task=new AbortController()
    void request<Data>('learn/browser/sources/'+source,undefined,task.signal).then(table=>{
      if(task.signal.aborted)return
      if(saved&&table.schema_id!==saved.recipe.schema_id)fail('schema')
      else{
        const previous=initial.current
        if(!revision&&previous?.id===id&&previous.snapshot===table.snapshot)choose(previous.row)
        load(table)
      }
    }).catch(()=>{if(!task.signal.aborted)fail('source')})
    return ()=>task.abort()
  },[source,revision,saved?.recipe.schema_id,id])
  const refresh=(feed:Feed)=>{
    load(undefined);fail('');choose(0);setBindings({});pick(feed);reload(n=>n+1)
  }
  const bound=saved||source==='fixed'||Object.values(mapping).some(Boolean)
  const prepare=async()=>{
    if(!data||busy||!bound||!name.trim())return
    work(true);fail('')
    const recipe=saved?.recipe??{recording:id,source,schema_id:data.schema_id,
      steps:steps.map((s,i)=>({kind:s.kind,column:mapping[i]||null}))}
    try{
      const answer=await request<Resolved>('learn/browser/prepare',{recipe,snapshot:data.snapshot,row})
      remember({id,row,snapshot:data.snapshot})
      if(saved)await link.command('queue',{id,values:answer.values})
      else await link.command('save',{id,name:name.trim(),recipe:answer.recipe})
    }catch(e){fail((e as Error).message==='409'?'stale':'invalid')}
    finally{work(false)}
  }
  return <section className="br-box">
    <div className="br-row"><h2>{saved?saved.name:t('Kiểm tra các bước','Review recorded steps')}</h2>
      {saved&&<button className="lr-subtle" disabled={busy} onClick={()=>{
        if(confirm(t('Xóa agent này khỏi trình duyệt?','Delete this agent from this browser?')))
          void link.command('remove',{id}).catch(()=>{})
      }}><Trash2/>{t('Xóa','Delete')}</button>}</div>
    {saved&&Number(link.status?.version.split('.')[0])>=2&&<section className="br-sharing">
      <p>{saved.shared?t('Factory có thể dùng kỹ năng này.','Factory can use this skill.'):
        t('Chia sẻ tên kỹ năng, loại thao tác và tên cột với Factory để dùng lại trong Pip. Giá trị và vị trí ô vẫn ở tiện ích.',
          'Share the skill name, action types and column names with Factory for reuse in Pip. Values and locators stay in the extension.')}</p>
      <button disabled={busy} onClick={()=>void link.command('publish',{
        id,session:recorderSession(),purpose:saved.name,allow:!saved.shared,
      }).catch(()=>{})}>{saved.shared?t('Ngừng chia sẻ','Stop sharing'):t('Dùng với Factory','Use with Factory')}</button>
    </section>}
    {!saved&&<label>{t('Tên agent','Agent name')}<input maxLength={64} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label>}
    <div className="br-fields">
      <label>{t('Nguồn dữ liệu','Data source')}<select value={source} disabled={busy||!!saved} onChange={e=>refresh(e.target.value as Feed)}>
        {sources.map(k=><option key={k} value={k}>{labels[k]}</option>)}
      </select></label>
      {source!=='fixed'&&<><label>{t('Dòng dữ liệu','Data row')}<select value={row} disabled={busy||!data}
        onChange={e=>choose(Number(e.target.value))}>
        {data?.rows.map((r,i)=><option key={i} value={i}>{i+1} · {String(r[data.columns[0]]).slice(0,54)}</option>)}
      </select></label><button aria-label={t('Đọc lại nguồn','Reload source')} disabled={busy} onClick={()=>refresh(source)}><RefreshCcw/></button></>}
    </div>
    {!!data&&source!=='fixed'&&<div className="br-feed">
      <b>{source==='factory'?t('Đã có biên nhận','Run receipt verified'):data.sample?t('API mô phỏng','Simulated API'):t('API đã cấu hình','Configured API')}</b>
      {data.columns.some(k=>k.endsWith('_kVND'))&&<span>{t('Đơn vị kVND là nghìn đồng','kVND means thousands of Vietnamese đồng')}</span>}
      {data.columns.map(k=><span key={k}>{k} <strong>{data.rows[row][k]}</strong></span>)}
    </div>}
    {problem&&<p role="alert">{problem==='schema'?t('Nguồn đã đổi cấu trúc. Hãy tạo lại agent.','The schema changed. Rebuild this agent.'):
      problem==='source'&&source==='factory'?t('Cần chạy workflow đã áp dụng trong sandbox và có biên nhận trước.','First run an applied workflow with a sandbox receipt.'):
      problem==='stale'?t('Dữ liệu đã thay đổi. Đọc lại và kiểm tra trước khi chạy.','Data changed. Reload and review the row.'):
      t('Kiểm tra lại nguồn và các cột đã chọn.','Check the source and mapped fields.')}</p>}
    <Steps steps={steps} columns={data?.columns} row={data?.rows[row]} mapping={mapping}
      bind={saved||busy?undefined:(i,v)=>setBindings({...mapping,[i]:v})}/>
    {!bound&&<p>{t('Chọn cột cho ít nhất một ô nhập hoặc giữ nguyên dữ liệu mẫu.','Map a field to a column or keep recorded values.')}</p>}
    <p className="lr-small">{saved?t('Kiểm tra dòng này. Bạn sẽ xác nhận trên tab đích trước khi agent thao tác.',
      'Review this row. You will confirm in the destination tab before the agent acts.'):
      t('Các bước và giá trị cố định được lưu trong tiện ích trên máy này. Chỉ dùng dữ liệu mô phỏng.',
        'Steps and fixed values stay in this browser extension. Use synthetic data only.')}</p>
    <div className="br-row">
      {!saved&&<button disabled={busy} onClick={()=>void link.command('reset',{id}).catch(()=>{})}>{t('Bỏ bản ghi','Discard recording')}</button>}
      <button className="lr-primary" disabled={busy||!name.trim()||!data||!bound} onClick={()=>void prepare()}>
        {saved?<Play/>:<CheckCircle2/>}{saved?t('Chạy ở tab khác','Run in another tab'):t('Tạo agent','Create agent')}</button>
    </div>
  </section>
}

function LiveActions({link,state}:{link:BrowserLink;state:Snapshot}){
  const {t}=useLanguage()
  const {phase,id,steps,done,origin,reason}=state
  const command=(op:string)=>void link.command(op,{id}).catch(()=>{})
  const [selected,select]=useState('')
  const [last,remember]=useState<PickedRow>()
  const agent=state.agents.find(a=>a.id===selected)??state.agents[0]
  if(phase==='direct')return null
  if(phase==='review')return <><p>{origin} · {steps.length} {t('bước đã ghi','steps recorded')}</p>
    <RecipeEditor key={id} remember={remember} link={link} steps={steps} id={id!}/></>
  if(phase==='armed'||phase==='queued')return <section className="br-box br-wait">
    <h2>{phase==='armed'?t('Chọn tab để làm mẫu','Choose a demonstration tab'):t('Chờ xác nhận ở tab đích','Waiting for destination approval')}</h2>
    <p>{phase==='armed'?t('Mở tab cần ghi. Bấm biểu tượng ATOMS trên thanh công cụ Chrome, chọn “Ghi trên tab này”, rồi thực hiện các bước. Bấm Dừng trên trang khi xong.',
      'Open your demonstration tab. Select ATOMS in the Chrome toolbar, choose “Record this tab”, then perform the steps. Select Stop on the page when done.'):
      t('Mở cùng trang ở một tab khác. Bấm tiện ích ATOMS, kiểm tra giá trị rồi chọn “Chạy trên tab này”.',
        'Open the same page in a different tab. Select ATOMS, review the values and choose “Run on this tab”.')}</p>
    {phase==='queued'&&<><b>{origin}</b><Steps steps={steps.map(s=>({...s,column:undefined}))}/></>}
    <button onClick={()=>command('cancel')}>{t('Hủy','Cancel')}</button>
  </section>
  if(phase==='recording'||phase==='running')return <section className="br-box" aria-live="polite">
    <h2>{phase==='recording'?t('Đang ghi thao tác','Recording actions'):t('Đang chạy','Running')} · {origin}</h2>
    <p>{phase==='running'?done+' / '+steps.length:steps.length+' / 40'}</p>
    <button onClick={()=>command(phase==='recording'?'finish':'cancel')}><Square/>{t('Dừng','Stop')}</button>
    <Steps steps={steps.map(s=>({...s,column:undefined}))}/>
  </section>
  return <>
    {phase==='finished'&&!state.directResult&&<p className="br-output" role="status"><CheckCircle2/>{t('Đã thực hiện','Completed')} {done}/{steps.length} · {origin}</p>}
    {phase==='error'&&reason!=='changed'&&<p role="alert">{t('Đã dừng sau ','Stopped after ')}{done}/{steps.length}.
      {' '}{reason==='ambiguous'?t('Có nhiều ô trùng tên.','More than one matching field.'):
        reason==='missing'?t('Không tìm thấy ô phù hợp trên trang đích.','No matching control on the destination page.'):
        reason==='expired'?t('Đã hết thời gian.','Session expired.'):
        t('Kiểm tra lại trang và các ô nhập trước khi chạy lại.','Check the page and fields before retrying.')}</p>}
    <section className="br-box br-start">
      <h2>{t('Làm mẫu trên một tab','Teach from a tab')}</h2>
      <p>{t('Ghi tối đa 40 bước trong hai phút sau khi bạn xác nhận trên tab đã chọn. Khi chạy lại, hãy mở cùng trang ở tab khác.',
        'Record up to 40 steps in two minutes after confirming on the chosen tab. To replay, open the same page in another tab.')}</p>
      <button className="lr-primary" disabled={link.busy} onClick={()=>{select('');command('arm')}}><MousePointerClick/>{t('Ghi thao tác mới','Record new actions')}</button>
    </section>
    {agent&&<>
      <label>{t('Agent đã lưu','Saved agents')}<select value={agent.id} onChange={e=>select(e.target.value)}>
        {state.agents.map(a=><option key={a.id} value={a.id}>{a.name} · {a.origin}</option>)}
      </select></label>
      <RecipeEditor key={agent.id} last={last} remember={remember} id={agent.id} saved={agent} steps={agent.steps} link={link}/>
    </>}
  </>
}

export function BrowserAgents({link}:{link:BrowserLink}){
  const {t,language}=useLanguage()
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    if(link.status?.phase)heading.current?.scrollIntoView({block:'nearest'})
  },[link.status?.phase,link.status?.direct?.stage])
  return <div className="br-workspace">
    {link.online?<div className="br-row"><h1 ref={heading}>{t('Agent trình duyệt','Browser agents')}</h1><Status link={link}/></div>:
      <BrowserInstall link={link}/>}
    <DirectBrowser link={link} download={<DownloadLink/>}/>
    {link.online&&link.status&&!link.status.direct&&<div className="br-row">
      <a className="br-example" href={'/?view=recorder&demo=dispatch&lang='+language} target="_blank" rel="noopener noreferrer">
        {t('Mở phiếu mẫu ở tab mới','Open a sample form in a new tab')}<ArrowUpRight/></a>
    </div>}
    {link.problem&&<p role="alert">{link.problem==='busy'?t('Một tab khác đang điều khiển phiên. Hãy quay lại tab đó.','Use the other tab controlling this session.'):
      t('Không thể thực hiện. Kiểm tra phiên hiện tại và giới hạn 12 agent đã lưu.',
      'Cannot continue. Check the active session and the limit of 12 saved agents.')}</p>}
    {link.online&&link.status&&<LiveActions link={link} state={link.status}/>}
    <p className="lr-small br-privacy">{!link.online?
      t('Chỉ dùng dữ liệu mô phỏng. ATOMS không ghi lại phím bấm hay mật khẩu.','Use synthetic data only. ATOMS doesn’t record keystrokes or passwords.'):
      t('Chỉ dùng dữ liệu mô phỏng. Hỗ trợ ô nhập, danh sách chọn, ô đánh dấu và nút thông thường. Không ghi phím, mật khẩu hay nội dung toàn trang.',
      'Use synthetic data only. Supports form fields, selections, checkboxes and ordinary buttons. No keystrokes, passwords or page dumps.')}</p>
  </div>
}
