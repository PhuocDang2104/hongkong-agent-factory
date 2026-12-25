import { useEffect, useState } from 'react'
import { request } from '../recorder/flow'
import { useLanguage } from '../language'
import { account } from '../shared'
import { nameOf } from '../recorder/learn/contracts'
import { description, type Tool } from '../skillCatalog'
import './registry-view.css'

type Registry={
  business:Record<string,{description:string;runtime:'sheet'|'studio';version:number}>
  execution:{sheet:Record<string,{id:string;usage:string}>;studio:Record<string,string>}
  sources:Record<string,Record<string,string>>
  connectors:Record<string,string>
  generated?:{id:string;name:string;source:string;inputs:string[];output:string;purpose:string}[]
}

export function RegistryView(){
  const {t,vi}=useLanguage()
  const [skills,set]=useState<Registry>()
  const [error,fail]=useState(false)
  useEffect(()=>{
    const abort=new AbortController()
    request<Registry>('learn/skills?input_reports='+String(!!account),undefined,abort.signal)
      .then(set).catch(()=>{if(!abort.signal.aborted)fail(true)})
    return ()=>abort.abort()
  },[])
  if(error)return <p role="status">{t('Chưa tải được kỹ năng của Pip.','Could not load Pip skills.')}</p>
  if(!skills)return null
  const names:Record<string,string>={
    'invoice-reconciliation':t('Đối chiếu hóa đơn với đơn mua hàng','Reconcile invoices and purchase orders'),
    'table-analysis':t('Phân tích dữ liệu bảng','Analyze table data'),
    'studio-workflow':t('Tạo quy trình Studio','Build Studio workflows'),
  }
  const usage=(id:string)=>id==='partition'?t('Tách dòng thiếu dữ liệu','Separate incomplete rows'):nameOf(t,id)
  const sheet=Object.entries(skills.execution.sheet)
  const studio=Object.entries(skills.execution.studio)
  return <section className="pip-skills">
    <h3>Pip · Factory</h3>
    {!!skills.generated?.length&&<details open><summary>{t('Kỹ năng đã duyệt','Approved skills')} · {skills.generated.length}</summary>
      <dl>{skills.generated.map(skill=><div key={skill.id}><dt>{skill.name}</dt>
        <dd>{skill.source} · {skill.inputs.join(', ')} → {skill.output}</dd><dd>{skill.purpose}</dd>
      </div>)}</dl></details>}
    <details><summary>{t('Kỹ năng nghiệp vụ','Business skills')} · {Object.keys(skills.business).length}</summary>
      <dl>{Object.entries(skills.business).map(([id,b])=><div key={id}>
        <dt>{names[id]??id}</dt><dd>{id} · v{b.version} · {b.runtime}</dd>
      </div>)}</dl>
    </details>
    <details><summary>{t('Kỹ năng thực thi','Execution skills')} · {sheet.length+studio.length}</summary>
      <dl>{sheet.map(([id,b])=><div key={id}><dt>{usage(id)}</dt><dd>{b.id}</dd></div>)}
        {studio.map(([id,usage])=><div key={id}><dt>studio.{id}</dt><dd>{vi?description(id as Tool,true)??usage:usage}</dd></div>)}</dl>
    </details>
    <details><summary>{t('Nguồn mẫu và kết nối','Sample sources and connectors')}</summary>
      <dl>{Object.entries(skills.sources).map(([id,b])=><div key={id}><dt>{nameOf(t,id)}</dt><dd>{Object.keys(b).join(' · ')}</dd></div>)}
        {Object.entries(skills.connectors).map(([id,v])=><div key={id}><dt>{id}</dt><dd>{vi?(id==='apify'?'Nguồn mẫu trong ATOMS':'Chỉ đọc dữ liệu mẫu'):v}</dd></div>)}</dl>
    </details>
  </section>
}
