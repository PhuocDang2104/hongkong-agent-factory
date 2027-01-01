import { identity } from '../runtimeTrace'
import type { Desk, Receipt } from '../operations'
import { checkGraph, type Execution, type Graph } from '../pipeline'
import { request } from '../recorder/flow'

type Row = Record<string,string|number|null>
export type SheetOutput = {columns:string[];rows:Row[];exceptions:{row:Row;missing:string[]}[]}
type Run = SheetOutput & {values:Record<string, Row[]>;digest:string}

function operations(graph:Graph) {
  return checkGraph(graph).map(id=>{
    const {skill,text,label}=graph.nodes.find(node=>node.id===id)!.data
    return [id,skill,label,text,graph.edges.filter(e=>e.target===id).map(e=>e.source).sort()]
  })
}

export function ensureTableGraph(graph:Graph, original:Graph) {
  if(JSON.stringify(operations(graph))!==JSON.stringify(operations(original)))
    throw Error('The table plan changed. Restore the tested workflow before running.')
}

export async function tableExecution(desk:Desk, graph:Graph, trigger:string) {
  const rev=desk.session.versions[desk.version-1]
  const f=rev?.factory
  if(!f?.table)return
  ensureTableGraph(graph,f.graph)
  const runtime=identity(desk,trigger)
  const {columns,rows,exceptions,values,digest}=await request<Run>('learn/project/run',{
    runtime,brief:rev.request,language:f.language,approval:f.table,digest:f.digest,
  })
  if(digest!==f.digest)throw Error('Factory revision changed.')
  const vi=document.documentElement.lang==='vi'
  const result:Execution={
    order:checkGraph(graph),values:{},lines:[],
  }
  for(const id of result.order){
    result.values[id]=values[id].map(row=>Object.entries(row).map(([k,v])=>k+' · '+(v??'—')).join(' | '))
  }
  result.lines=result.values.output
  const receipt:Receipt={
    lines:result.lines, status:'COMPLETED', at:Date.now(),version:desk.version, trigger, action:'report',next:'',
    traceRun:runtime.run_id,sheet:{columns,rows,exceptions},
    summary:vi?rows.length+' kết quả · '+exceptions.length+' dòng thiếu dữ liệu'
      :rows.length+' results · '+exceptions.length+' incomplete rows',
  }
  return {result,receipt,pendingReview:undefined}
}
