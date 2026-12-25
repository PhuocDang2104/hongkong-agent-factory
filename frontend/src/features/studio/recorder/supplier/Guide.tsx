import {useEffect, useRef, type ReactNode} from 'react'
import {Pip} from '../workspace/Pip'
import {useLanguage} from '../../language'
import type {CaseRow, SourceApp, Translate} from './types'

export type Beat = {
  app:SourceApp|'sheet'
  detail:boolean
  target:string
  caption:string
}
export function tour(row:CaseRow, pip:boolean, t:Translate):Beat[] {
  const id=row.id
  const pick='[data-pick="'+id+'"]'
  const tab=(app:string)=>'[data-browser-tab="'+app+'"]'
  const latest=row.riskHistory.at(-1)
  const risk=latest?'v'+latest.version+' · '+latest.status:row.risk
  return [
    {app:'teams', detail:false,target:pick,caption:pip?
      t('Pip bắt đầu với hợp đồng mở rộng '+id+'.', 'Pip starts with the expansion contract '+id+'.'):
      t('Mai Linh nhắc tới hai hợp đồng của Lotus Storage. An mở hồ sơ bảo trì trước.', 'Mai Linh mentions two Lotus Storage contracts. An starts with maintenance.')},
    {app:'teams',detail:true,target:'[data-fact]',caption:t('Tin nhắn cho biết việc cần kiểm tra. Kết luận phải dựa vào hồ sơ.', 'The thread gives context. The records determine the outcome.')},
    {app:'teams',detail:true,target:tab('ariba'),caption:''},
    {app:'ariba',detail:false,target:pick,caption:t('Tra theo mã hợp đồng '+id+', tránh nhầm hai hồ sơ cùng tên nhà cung cấp.', 'Search by '+id+' to distinguish agreements with the same vendor.')},
    {app:'ariba',detail:true,target:'[data-fact]',caption:row.stage+' · '+row.vendorId+' · '+
      t('Chờ '+row.days+' ngày. Hợp đồng đã hoàn tất điều khoản.', 'Waiting '+row.days+' days. The terms are final.')},
    {app:'ariba',detail:true,target:tab('risk'),caption:''},
    {app:'risk',detail:false,target:pick,caption:''},
    {app:'risk',detail:true,target:'[data-fact]',caption:risk+'. '+(pip?
      t('Hồ sơ mở rộng đã qua thẩm định.', 'The expansion has cleared its assessment.'):
      t('Bản này thay thế v1 Cleared. Risk còn chờ bằng chứng bảo mật.', 'This supersedes v1 Cleared. Risk still needs security evidence.'))},
    {app:'risk',detail:true,target:tab('suppliers'),caption:''},
    {app:'suppliers',detail:false,target:pick,caption:''},
    {app:'suppliers',detail:true,target:'[data-fact]',caption:row.vendorId+' · '+row.supplier+
      t(' vẫn đang hoạt động.',' is active.')},
    {app:'suppliers',detail:true,target:tab('sheet'),caption:''},
    {app:'sheet',detail:false,target:'[data-insert]',caption:pip?
      t('Pip ghi kết quả vào dòng riêng cho '+id+'.', 'Pip records '+id+' on its own row.'):
      t('An ghi hồ sơ và đính kèm đường dẫn về từng nguồn.', 'An adds the contract and its source links.')},
    {app:'sheet',detail:true,target:'[data-result="'+id+'"]',caption:row.status+' · '+row.ownerName+'. '+(row.ready?
      t('Có thể trình ký. Quyết định ký vẫn thuộc về người có thẩm quyền.', 'Ready for an authorized signer to review.'):
      t('Cần hỏi Risk về tiến độ bổ sung bằng chứng.', 'Ask Risk when the evidence will be available.'))},
  ]
}

// Follow real DOM targets after the source pane has loaded and scrolled to its selection.
export function Pointer({beat, pip, speed}:{beat:Beat;pip:boolean;speed:number}){
  const tip=useRef<HTMLDivElement>(null)
  const note=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const target=document.querySelector<HTMLElement>('.supplier-room '+beat.target)
    if(!target)return
    target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    target.dataset.spot=pip?'pip':'an'
    function place(){
      if(!target||!tip.current)return
      const box=target.getBoundingClientRect()
      const x=Math.max(5,Math.min(innerWidth-32,box.left+Math.min(140,box.width*.68)))
      const y=Math.max(4,Math.min(innerHeight-32,box.top+box.height*.68))
      tip.current.style.transform='translate3d('+x+'px,'+y+'px,0)'
      if(note.current){
        const {offsetWidth:w, offsetHeight:h}=note.current
        const gap=innerWidth<520&&beat.app==='teams'&&!beat.detail?100:46
        const top=y+gap+h>innerHeight?y-h-26:y+gap
        note.current.style.left=Math.max(10,Math.min(innerWidth-w-10,x-26))+'px'
        note.current.style.top=Math.max(8,top)+'px'
      }
    }
    place()
    const observer=new ResizeObserver(place)
    observer.observe(target)
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,true)
    return ()=>{
      delete target.dataset.spot
      observer.disconnect()
      window.removeEventListener('resize',place)
      window.removeEventListener('scroll',place,true)
    }
  },[beat.target,beat.app,beat.detail,pip])
  return <>
    <div className="sr-pointer" data-pip={pip} ref={tip} style={{transitionDuration:500/speed+'ms'}}>
      <svg viewBox="0 0 28 32" aria-hidden="true">
        <path fill="currentColor" stroke="white" strokeWidth="1.8" strokeLinejoin="round"
          d="M2 2L4 26l6-6 5 10 5-3-6-9 9-1Z"/>
      </svg>
      {pip&&<Pip motion="working"/>}
    </div>
    {beat.caption&&<div ref={note} className="sr-caption" role="status">{beat.caption}</div>}
  </>
}

export function Prompt({pip,title,children,actions}:{
  pip:boolean;title:string;children:ReactNode;actions:ReactNode
}){
  const {t}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  return <dialog className="sr-prompt" ref={dialog} aria-labelledby="sr-title"
    onCancel={event=>{event.preventDefault();dialog.current?.querySelector<HTMLButtonElement>('[data-dismiss]')?.click()}}>
    <div className="sr-ident">{pip?<Pip motion="idle"/>:<i>MA</i>}
      {pip?t('Phần 2 / 2 · Lượt của Pip','Part 2 / 2 · Pip’s turn'):
        t('Phần 1 / 2 · Minh An làm mẫu','Part 1 / 2 · Minh An demonstrates')}</div>
    <h1 id="sr-title">{title}</h1>
    {children}
    <footer>{actions}</footer>
  </dialog>
}
