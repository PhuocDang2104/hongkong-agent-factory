import { block, checkGraph, wire, type Graph } from './pipeline'

export type ReportRule = {
  op:'asc'|'desc'|'eq'|'ne'|'gt'|'ge'|'lt'|'le'|'within'|'limit'
  field:string
  kind:'number'|'text'|'date'
  value:string
  days:number
  flag:string
}

export const reportRules=(graph:Graph)=>graph.nodes.find(n=>n.data.skill==='tableReport')?.data.reportRules??[]

export function ruleText(rule:ReportRule,vi:boolean){
  const {op,field,value,days,flag}=rule
  if(op==='limit')return vi?'Giữ '+value+' dòng đầu':'First '+value+' rows'
  if(op==='asc'||op==='desc')return field+' '+(op==='asc'?(vi?'tăng dần':'ascending'):(vi?'giảm dần':'descending'))
  const predicate=op==='within'?(vi?'trong '+days+' ngày từ ':'within '+days+' days from ')+value
    :({eq:'=',ne:'≠',gt:'>',ge:'≥',lt:'<',le:'≤'})[op]+' '+value
  return (flag?(vi?'Đánh dấu “':'Flag “')+flag+'” '+(vi?'khi ':'when '):(vi?'Giữ dòng có ':'Keep '))+field+' '+predicate
}

export function configureReport(graph:Graph,rules:ReportRule[],vi:boolean){
  inputKinds(graph)
  const nodes=graph.nodes.map(n=>n.data.skill==='tableReport'?{...n,data:{...n.data,reportRules:rules}}:n)
  const text=rules.length?rules.map(r=>ruleText(r,vi)).join(' · '):(vi?'Bỏ các quy tắc xử lý bảng':'Clear table rules')
  return {before:{graph},after:{graph:{nodes,edges:graph.edges}},text}
}

export type ReportTable = {
  columns:string[]
  rows:{cells:string[];evidence:string}[]
  summary:string
  model:string
}
export const needsInput = (skills:readonly unknown[] = []) =>
  skills.some(s=>s==='imageInput'||s==='textInput'||s==='tableReport')

export function inputSkills(skills:readonly unknown[] = []) {
  const inputs = (['imageInput','textInput'] as const).filter(s=>skills.includes(s))
  if(!inputs.length) inputs.push('textInput')
  return [...inputs,'tableReport' as const,...(skills.includes('hitl')?['hitl' as const]:[])]
}

export function inputWorkflow(skills:readonly unknown[]):Graph {
  const sources=inputSkills(skills).filter(s=>s==='imageInput'||s==='textInput')
  const review=skills.includes('hitl')
  return {
    nodes:[...sources.map((s,i)=>block(s,0,sources.length===1?120:20+i*200)),block('tableReport',240,120),
      ...(review?[block('hitl',450,120)]:[]),block('output',review?660:480,120,'Report')],
    edges:[...sources.map(s=>wire(s,'tableReport')), ...review?[wire('tableReport','hitl'),wire('hitl','output')]:[wire('tableReport','output')]],
  }
}

// Do not call the model when the edited graph would skip a gate or mix in demo rows.
export function inputKinds(graph:Graph) {
  checkGraph(graph)
  const kinds=graph.nodes.map(n=>n.data.skill)
  const sources=kinds.filter(s=>s==='imageInput'||s==='textInput')
  const expected=inputWorkflow(kinds)
  const skill=(id:string)=>graph.nodes.find(n=>n.id===id)?.data.skill
  if(new Set(kinds).size!==kinds.length||expected.nodes.length!==kinds.length||
    expected.edges.length!==graph.edges.length||!expected.edges.every(({source,target})=>
      graph.edges.some(e=>skill(e.source)===source&&skill(e.target)===target)))
    throw Error('Connect Image input or Text / CSV to Extract & summarize, then optional human review and one output.')
  return sources
}

export function reportLines(table:ReportTable) {
  return table.rows.map(row=>row.cells.map((v,i)=>table.columns[i]+': '+(v||'—')).join(' · '))
}
