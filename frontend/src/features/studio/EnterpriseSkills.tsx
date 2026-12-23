import { useState } from 'react'
import { Copy, ShieldCheck } from 'lucide-react'
import { type Fields, useServer } from './enterprise'
import { Feedback, Summary, mask } from './EnterpriseDetails'
import type { Bank } from './bank'
import { isVnpt } from './vnptSkills'
import { Glyph } from './SkillShelf'
import { RagPreview } from './RagPreview'

export function ConfigFields({config, save, disabled}:{config:Fields; save:(config:Fields)=>void; disabled:boolean}) {
  return Object.entries(config).map(([key,value]) => {
    const label = key.replaceAll('_',' ')
    return typeof value==='boolean'
      ? <label key={key} className="sv-check"><input type="checkbox" disabled={disabled} checked={value}
          onChange={e => save({...config,[key]:e.target.checked})}/>{label}</label>
      : <label key={key}>{label}<input type="number" value={String(value)} min="0" max="365" disabled={disabled}
          onChange={e => save({...config,[key]:Number(e.target.value)})}/></label>
  })
}

export function EnterpriseSkills({filter,policies}:{filter:string;policies?:Bank['policies']}) {
  const {data,locked,mutate} = useServer()
  const [chosen, pick] = useState('')
  const [title,name] = useState('')
  const [config,set] = useState<Fields>({})
  const matches = (s:{title:string;skill:string}) => (s.title+' '+s.skill).toLowerCase().includes(filter.trim().toLowerCase())
  const catalog = data?.catalog.filter(matches) ?? []
  const variants = data?.skills.filter(matches) ?? []
  const skill = catalog.find(s => s.skill===chosen) ?? catalog[0]
  const current = skill?.skill===chosen ? config : skill?.config ?? {}
  async function derive() {
    const result=await mutate('/skills/derive',{skill:skill.skill, title:mask(title.trim()), config:current})
    if (result) { name('');pick('') }
  }
  return <details className="sv sv-skill-bank">
    <summary><ShieldCheck/> Enterprise skills · {catalog.length} · {variants.length} copies</summary>
    <Feedback/>
    {skill && <div className="sv-box">
      <label>Versioned skill
        <select value={skill.skill} onChange={e => {
          pick(e.target.value)
          set(catalog.find(s => s.skill===e.target.value)?.config ?? {})
        }}>
          {catalog.map(s => <option key={s.skill} value={s.skill}>{s.title} · {s.skill}</option>)}
        </select>
      </label>
      {skill.provider==='VNPT' && (isVnpt(skill.adapter)
        ? <Glyph skill={skill.adapter}/>
        : <img src="/vnpt-ai.svg" width="49" alt="VNPT AI"/>)}
      <Summary value={{inputs:skill.inputs,output:skill.output,tool:skill.tool,model:skill.model,mode:skill.mode}}/>
      {skill.adapter==='smartbotRag' && skill.mode==='FIXTURE' && <RagPreview policies={policies}/>}
      {skill.can_derive!==false && <>
      <ConfigFields disabled={locked} config={current} save={next => {pick(skill.skill);set(next)}}/>
      <label>Copy name<input value={title} maxLength={80} onChange={e => name(e.target.value)}/></label>
      <button disabled={locked || !title.trim()} onClick={derive}><Copy/> Create versioned copy</button>
      <p>Copies leave existing workflows unchanged. Choose a copy in Canvas to preview its configuration.</p>
      </>}
    </div>}
    {variants.map(s => <details key={s.id}><summary>{s.title} · {s.skill}</summary><Summary value={s}/></details>)}
  </details>
}
