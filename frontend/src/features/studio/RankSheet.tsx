import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, CheckCircle2, ChevronRight, Download, FileSpreadsheet, X } from 'lucide-react'
import { checks, coachingExample, type Rank } from './ranking'
import { useLanguage } from './language'
import { account } from './shared'
import './rank-sheet.css'

export function CanvasWindow({title,children,close,actions}:{title:string;children:ReactNode;close:()=>void;actions?:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null)
  const {t}=useLanguage()
  useEffect(()=>{const box=ref.current!;box.showModal();return ()=>box.close()},[])
  return createPortal(<dialog ref={ref} className="rank-window" aria-label={title} onCancel={close}
    onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <header><FileSpreadsheet/><strong>{title}</strong>{actions}
      <button onClick={close} aria-label={t('Đóng','Close')}><X/></button>
    </header>
    {children}
  </dialog>,document.body)
}

function AudioClip({id}:{id:string}) {
  const {t}=useLanguage()
  const [url,setUrl]=useState('')
  const [error,fail]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    let href=''
    account?.voice(id,controller.signal).then(blob=>{
      if(!controller.signal.aborted){href=URL.createObjectURL(blob);setUrl(href)}
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(href)URL.revokeObjectURL(href)}
  },[id])
  return error?<small role="alert">{t('Không tải được bản ghi','Recording unavailable')}</small>
    :<audio controls preload="metadata" aria-label={id} src={url||undefined}/>
}

function download(rows:Rank[],vi:boolean) {
  const values=rows.map((row,i)=>[i+1,row.name,row.score,...(row.type==='call'?
    [row.topic,row.tone,row.summary,...row.flags.split(''),coachingExample(row.flags,vi)??'']:
    [row.mentions.length,row.mentions.map(m=>m.tone).join(' / '),row.mentions.map(m=>m.summary).join(' / '),row.mentions.map(m=>location.origin+m.path).join(' ')])])
  const headings=rows[0].type==='call'?['Call','Score','Topic','Sentiment','Summary',...checks.map(c=>c.name),'Practice example']:['Supplier','Score','Posts','Sentiments','Summary','Sources']
  const csv=[['Rank',...headings],...values].map(cols=>cols.map(value=>{
    const cell=String(value)
    return '"'+(/^[\s]*[=+@-]/.test(cell)?"'":"")+cell.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  a.download=rows[0].type+'-ranking.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

export function RankSheet({title,rows,close,at,provenance}:{title:string;rows:Rank[];close:()=>void;at:number;provenance:string}) {
  const {t,vi}=useLanguage()
  const [active,pick]=useState(0)
  const selected=rows[active]
  const calls=selected.type==='call'
  const sentiment=(v:string)=>vi?v:v==='Tiêu cực'?'Negative':v==='Tích cực'?'Positive':'Neutral'
  function toneBadge(row:Rank) {
    const values = row.type==='call' ? [row.tone] : row.mentions.map(m=>m.tone)
    const positive=values.includes('Tích cực'), negative=values.includes('Tiêu cực')
    const tone = positive && negative ? 'mixed' : positive ? 'positive' : negative ? 'negative' : 'neutral'
    const label = tone==='mixed' ? t('Trái chiều','Mixed') : sentiment(positive?'Tích cực':negative?'Tiêu cực':'Trung lập')
    return <span className={'rank-tone '+tone}>{label}</span>
  }
  const misses=checks.map((check,i)=>({check,count:rows.filter(r=>r.type==='call'&&r.flags[i]==='0').length})).sort((a,b)=>b.count-a.count)[0]
  const negative=rows.filter(r=>r.type==='supplier' && r.mentions.some(m=>m.tone==='Tiêu cực')).length
  const label=calls?t('Cuộc gọi','Call'):t('Nhà cung cấp','Supplier')
  return <CanvasWindow title={title} close={close} actions={<button onClick={()=>download(rows,vi)}><Download/> CSV</button>}>
    <div className="rank-meta">
      <b>{rows.length} {calls?t('cuộc gọi','calls'):t('nhà cung cấp','suppliers')}</b>
      <span>{new Date(at).toLocaleString(vi?'vi-VN':'en-GB',{dateStyle:'medium',timeStyle:'short'})}</span>
      <span>{calls?t('Kho âm thanh · Speech to text mô phỏng','Audio library · Speech to text preview'):provenance.split(' · Workflow')[0].replace('cached', t('bộ nhớ đệm','cached')).replace('Sample board',t('Nguồn dự phòng','Sample board'))+t(' · Bài đăng mô phỏng',' · Sample posts')}</span>
    </div>
    <div className="rank-body">
      <div className="rank-table">
        <table>
          <thead><tr><th>#</th><th>{label}</th><th>{t('Điểm','Score')}</th><th>{calls?t('Cảm xúc','Tone'):t('Bài đăng','Posts')}</th><th/></tr></thead>
          <tbody>{rows.map((row,i)=><tr key={row.name} data-active={i===active} onClick={()=>pick(i)}>
            <td>{i+1}</td>
            <td><button aria-pressed={i===active} onClick={()=>pick(i)}>{row.name}</button>
              <small>{row.type==='call'?row.topic:[...new Set(row.mentions.map(m=>m.platform))].join(' · ')}</small></td>
            <td><strong>{row.score}</strong><meter value={row.score} min="0" max="100"/></td>
            <td>{row.type==='supplier' && <span className="rank-volume">{row.mentions.length}</span>}{toneBadge(row)}</td>
            <td><ChevronRight/></td>
          </tr>)}</tbody>
        </table>
      </div>
      <section key={selected.name} className="rank-evidence">
        <small>{t('Chi tiết','Evidence')} · {active+1} / {rows.length}</small>
        <h2>{selected.name}</h2>
        {selected.type==='call'?<>
          {selected.playable&&<AudioClip key={selected.name} id={selected.name}/>}
          <p>{selected.summary}</p>
          <h3>{t('Cách xử lý','Call handling')}</h3>
          {checks.map((check,i)=><div key={check.name} className="rank-check" data-met={selected.flags[i]==='1'}>
            {selected.flags[i]==='1'?<CheckCircle2/>:<ChevronRight/>}
            {selected.flags[i]==='1'?(vi?check.vi:check.name):(vi?check.vn:check.tip)}
          </div>)}
          {selected.flags.includes('0')&&<div className="rank-practice"><b>{t('Thử cách nói này','Try saying')}</b>
            <p>“{coachingExample(selected.flags,vi)}”</p></div>}
          {selected.score===100&&<p>{t('Hãy tiếp tục xác nhận thời gian và bước xử lý với người gọi.','Keep confirming your next action and deadline with the caller.')}</p>}
        </>:<>
          {selected.mentions.some(m=>m.tone==='Tiêu cực')&&<p className="rank-verify">{t('Kiểm tra phản ánh với hồ sơ gốc.','Verify the reported issue against the supplier file.')}</p>}
          {selected.mentions.map(m=><article key={m.path}>
            <a href={m.path} target="_blank" rel="noopener noreferrer">{m.platform} · {m.reference} <ArrowUpRight/></a>
            <p>{m.summary}</p><small>{sentiment(m.tone)}</small>
          </article>)}
        </>}
      </section>
    </div>
    <footer>
      {calls?<><b>{t('Điểm cần luyện','Coaching priority')} · {misses.count}/{rows.length} </b>
        {misses.count>0?(vi?misses.check.vn:misses.check.tip):t('Đã đạt đủ tiêu chí.','All four checks met.')}
        <small>{t('Mỗi dấu hiệu trong lời thoại được 25 điểm. Cảm xúc không tính điểm.','Four phrase checks worth 25 points each. Tone does not affect the score.')}</small>
      </>:<><b>{negative} {t('nhà cung cấp cần xác minh','suppliers to verify')}</b>
        <small>{t('Điểm cảm xúc tham khảo, không dùng để quyết định mua sắm.','Sentiment only. Verify sources before any procurement decision.')} 50 + 50 × ({t('tích cực − tiêu cực','positive − negative')}) / ({t('số bài','posts')} + 2)</small></>}
    </footer>
  </CanvasWindow>
}
