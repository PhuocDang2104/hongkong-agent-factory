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

export type CellFinding = {
  recordId:string
  column:number
  status:'uncertain'|'corrected'
  reason:string
  start:number
  end:number
  excerpt:string
  suggestion:string
  canBlank:boolean
  impact:'display'|'filter'|'sort'|'flag'
  decidedAt:number|null
}
export type CellDecision = Pick<CellFinding,'recordId'|'column'> & {
  action:'replace'|'blank'|'recheck'
  value?:string
}
export type ReviewCells = {
  desk:string
  reportRef:string
  baseRevision:number
  decisions:CellDecision[]
  decline?:boolean
}
export type ReportReview = {
  field_review_v2:boolean
  reportRef:string
  revision:number
  recordIds:string[]
  sourceKind:'text'|'ocr'
  requiresReview:boolean
  canApprove:boolean
  findings:CellFinding[]
}
export type ReportTable = {
  columns:string[]
  rows:{cells:string[];evidence:string}[]
  summary:string
  model:string
  review?:ReportReview|null
}

// This is a shortcut for reviewing omissions, never an approval decision.
export function optionalBlankGroups(table:ReportTable):CellFinding[][] {
  const review=table.review
  if(!review?.field_review_v2||review.canApprove||review.recordIds.length!==table.rows.length)return []
  const rows=new Map(review.recordIds.map((id,i)=>[id,table.rows[i]]))
  if(rows.size!==table.rows.length)return []
  const groups=new Map<number,CellFinding[]>()
  for(const cell of review.findings){
    if(cell.status!=='uncertain'||cell.reason!=='possible_omission'||cell.impact!=='display'||
      !cell.canBlank||cell.suggestion||!cell.excerpt.trim()||!table.columns[cell.column]||
      rows.get(cell.recordId)?.cells[cell.column]!=='')continue
    const group=groups.get(cell.column)??[]
    group.push(cell)
    groups.set(cell.column,group)
  }
  return [...groups.values()].filter(g=>g.length>1&&new Set(g.map(c=>c.recordId)).size===g.length)
}

export function canApprove(table:ReportTable) {
  const review=table.review
  return !!(review?.canApprove && review.reportRef && review.revision>0 &&
    review.recordIds?.length===table.rows.length && new Set(review.recordIds).size===table.rows.length &&
    review.findings?.every(cell=>cell.status==='corrected' && cell.decidedAt!==null &&
      cell.decidedAt>1 && cell.decidedAt<=review.revision && review.recordIds.includes(cell.recordId)))
}

export function canApproveStep(table:ReportTable|undefined,graph:Graph) {
  const hasReport=graph.nodes.some(n=>n.data.skill==='tableReport')
  if(!hasReport)return !table
  return !!table && canApprove(table) && !!table.review?.requiresReview
}
const reportSources=['imageInput','textInput','documentInput'] as const
const reportSource=(s:unknown):s is typeof reportSources[number]=>reportSources.some(key=>s===key)
export const needsInput = (skills:readonly unknown[] = []) =>
  skills.some(s=>reportSource(s)||s==='tableReport')

export function inputSkills(skills:readonly unknown[] = []) {
  const inputs = reportSources.filter(s=>skills.includes(s))
  if(!inputs.length) inputs.push('textInput')
  return [...inputs,'tableReport' as const,...(skills.includes('hitl')?['hitl' as const]:[])]
}

export function inputWorkflow(skills:readonly unknown[]):Graph {
  const sources=inputSkills(skills).filter(reportSource)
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
  const sources=kinds.filter(reportSource)
  const expected=inputWorkflow(kinds)
  const skill=(id:string)=>graph.nodes.find(n=>n.id===id)?.data.skill
  if(new Set(kinds).size!==kinds.length||expected.nodes.length!==kinds.length||
    expected.edges.length!==graph.edges.length||!expected.edges.every(({source,target})=>
      graph.edges.some(e=>skill(e.source)===source&&skill(e.target)===target)))
    throw Error('Connect Image, Document or Text / CSV input to Extract & summarize, then optional human review and one output.')
  return sources
}

export function reportLines(table:ReportTable) {
  return table.rows.map(row=>row.cells.map((v,i)=>table.columns[i]+': '+(v||'—')).join(' · '))
}
