import { useState, type CSSProperties } from 'react'
import { CircleHelp, ChevronRight, FileText, Play, Table2, Trash2, X } from 'lucide-react'
import { Pip } from '../recorder/workspace/Pip'
import { describeAgent, removeExample, tasks, type PracticeAgent } from './exampleAgent'

export function PracticeTip() {
  const [visible, setVisible] = useState(()=>{
    try {return !localStorage.getItem('atoms.local.tip.seen')} catch {return true}
  })
  if (!visible) return null
  return <div className="fa-tip" role="status">
    <Pip motion="idle"/>
    <span>Your sample is saved here. Choose <b>Try agent</b> to run it again. To describe your own task, select <b>New Agent</b>.</span>
    <button onClick={()=>{
      setVisible(false)
      try {localStorage.setItem('atoms.local.tip.seen','1')} catch { /* Dismiss for this visit. */ }
    }} aria-label="Dismiss tip"><X size={16}/></button>
  </div>
}

export function PracticeCard({agent,table,onRemove}:{
  agent: PracticeAgent; table?:boolean; onRemove:()=>void
}) {
  const [explain,toggle] = useState(false)
  const info = tasks[agent.task]
  const open = () => location.assign('/?view=pa&guide='+agent.task)
  const style = { '--hue':agent.task==='contracts'?256:215 } as CSSProperties
  const actions = <>
    <button className="fa-remove" title="Remove local example" aria-label={'Remove local example '+info.name}
      onClick={()=>{removeExample(agent.task);onRemove()}}><Trash2 size={15}/></button>
    <button className="agent-cta" onClick={open}><Play/>Try agent</button>
  </>
  if (table) return <tr className="agent-row" style={style}>
    <th scope="row"><button className="agent-name" onClick={open}>
      <span className="agent-port"><FileText/></span><span><strong>{info.name}</strong><small>{describeAgent(agent)}</small></span>
    </button></th>
    <td>Manual</td><td>Local sample</td><td>—</td><td><div className="agent-row-actions">{actions}</div></td>
  </tr>
  return <article className="tool-card agent-card fa-saved" style={style}>
    <button className="tool-info" onClick={open} aria-label={'Open '+info.name}>
      <span className="card-flow" aria-hidden="true">
        <span className="agent-port"><FileText/></span>
        <span className="agent-link"><ChevronRight/></span>
        <span className="agent-bot" data-style="1"><i/><b/><i/></span>
        <span className="agent-link"><ChevronRight/></span>
        <span className="agent-port"><Table2/></span>
        <span className="fa-local">Local sample</span>
      </span>
      <span className="agent-title"><strong>{info.name}</strong></span>
      <span className="agent-description">{describeAgent(agent)}</span>
    </button>
    <div className="agent-controls">
      <button className="fa-more" aria-expanded={explain} onClick={()=>toggle(!explain)}><CircleHelp size={15}/>How to use</button>
      {actions}
    </div>
    {explain && <div className="fa-usage">
      <b>1. Open Try agent</b><p>{info.hint}</p>
      <b>2. Run on sample data</b><p>Select Why? on a row to check the result.</p>
      <b>3. Review the report</b><p>{info.guard}</p>
    </div>}
  </article>
}
