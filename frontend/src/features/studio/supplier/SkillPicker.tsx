import { useState } from 'react'
import { Check, GripVertical, Plus, Search, UserRoundCheck, X } from 'lucide-react'
import { useLanguage } from '../language'
import { supplierBlocks, supplierLayout } from './flow'
import { processors, type Config, type NodeId } from './types'
import { SymbolIcon } from './SymbolIcon'

export const approvalType='application/x-atoms-approval'
export const toolType='application/x-atoms-tracker-skill'
export const optionalTools=['mail','extract','summary','gmail','ariba','risk','suppliers','join','filter','sheet','send',...processors] as const
export type Tool = typeof optionalTools[number]
export type Choice = Tool|'hitl'

export function SkillPicker({config,close,select,blocked}:{
  config:Config; close:()=>void; select:(choice:Choice)=>void; blocked:boolean
}){
  const {t}=useLanguage()
  const [search,find]=useState('')
  const [tip,highlight]=useState<Choice>()
  const blocks=supplierBlocks(config,t)
  const present=new Set<NodeId>(supplierLayout(config).spots.map(n=>n.id))
  const groups:[string,Choice[]][]=[
    [t('Khôi phục bước','Restore steps'),config.removed??[]],
    [t('Kiểm soát','Approval'),['hitl']],
    [t('Xử lý dữ liệu','Processing'),[...processors]],
    ['AI tools',['extract','summary']],
    [t('Email','Email'),(['mail','gmail'] as const).filter(k=>!config.removed?.includes(k))],
  ]
  const description = (id:Choice)=>id==='hitl'
    ?t('Kéo lên một bước để chờ duyệt trước khi đi tiếp.','Drop on a task to require approval before continuing.')
    :blocks[id].detail
  const title=(id:Choice)=>id==='hitl'?'Human-in-the-loop':blocks[id].title
  const norm=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const query=norm(search.trim())
  const matches=groups.map(([name,items])=>({name,items:items.filter(id=>norm([title(id),id,name,description(id)].join(' ')).includes(query))}))
  return <aside className="tracker-skills" aria-label={t('Kỹ năng cho Tracker','Tracker skills')}>
    <header><strong>{t('Thêm kỹ năng','Add skill')}</strong><button onClick={close} aria-label={t('Đóng','Close')}><X/></button></header>
    <label><Search/><input type="search" value={search} placeholder={t('Tìm kỹ năng','Search skills')} aria-label={t('Tìm kỹ năng','Search skills')} onChange={e=>find(e.target.value)}/></label>
    <div className="tracker-catalog">
      {matches.every(group=>!group.items.length)&&<p>{t('Không tìm thấy kỹ năng','No matching skills')}</p>}
      {matches.map(({name,items})=>items.length>0&&<section key={name}>
        <h3>{name}</h3>
        <div>{items.map(id=>{
          const active=id!=='hitl'&&present.has(id)
          return <button key={id} className={id==='hitl'?'drag-check':''} draggable={!active&&!blocked} disabled={active||blocked}
            aria-label={title(id)} title={description(id)}
            onPointerEnter={()=>highlight(id)} onFocus={()=>highlight(id)} onBlur={()=>highlight(undefined)} onPointerLeave={()=>highlight(undefined)}
            onClick={()=>select(id)} onDragStart={e=>{
              e.dataTransfer.setData(id==='hitl'?approvalType:toolType,id)
              e.dataTransfer.effectAllowed='copy'
            }}>
            <span>{id==='hitl'?<UserRoundCheck/>:<SymbolIcon id={id}/>}
              {id!=='hitl'&&blocks[id].skill&&<img src="/ai-tools.svg#symbol" alt=""/>}
            </span>
            <b>{title(id)}</b>
            {id==='hitl'?<Plus/>:active?<Check/>:<GripVertical/>}
          </button>
        })}</div>
      </section>)}
    </div>
    <footer>{blocked?t('Hoàn tất lượt duyệt trước khi sửa.', 'Finish the current review before editing.'):tip?description(tip):
      t('Bấm để chèn. Kéo vào Canvas và nối từ các cổng tròn.','Click to insert, or drag onto the canvas and connect the ports.')}</footer>
  </aside>
}
