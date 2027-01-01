import { type Definition, issue } from '../composer'
import { type Revision, type Session, count, packageTool } from '../factory'
import { block, checkGraph, evaluate, type Graph, type Choice } from '../pipeline'
import { inputKinds, needsInput } from '../inputReport'
import { registerOf, registerLines } from '../manualRegister'
import { request } from '../recorder/flow'
import { browserInventory } from '../recorder/learn/browserBridge'
import { account, equal, type AccountStore } from '../shared'
import { maskLocal } from '../supplier/privacy'
import {exchanges,recentHistory,replyChars} from './history'
import { projectChat, projectMemory, summarizeMemory } from '../conversation'
import { validRecipe, type Recipe } from '../recipes'
import type { PipRequest } from './queryProject'
import { planningRecipes } from './recipeLibrary'

type BuiltProject = {
  intent?:Revision['intent']
  factory: NonNullable<Revision['factory']>
  spec: Definition
  skills: Choice[]
  created_skills?: Recipe[]
  checkpoints: number[]
  reply: string
}

export function pipMemory(id:string, messages:Session['messages']=[]){
  const conversation=projectChat(id).flatMap(turn=>[
    {role:'You',text:turn.user},{role:'Query',text:turn.reply},
  ])
  const all=[...conversation,...messages]
  const history=recentHistory(all.slice(-2*exchanges).map(m=>({role:m.role,text:maskLocal(m.text.slice(0,replyChars))})),2*exchanges)
  const earlier=all.slice(0,all.length-history.length).filter(m=>m.role==='You').map(m=>m.text)
  return {history,memory_summary:summarizeMemory(projectMemory(id),earlier)}
}

// Exercise the actual Studio runtime with synthetic inputs before committing a tested graph.
// Approval tokens are local to this probe. No account, outside tool, run log or release is touched.
export function probeGraph(graph:Graph){
  checkGraph(graph)
  const register=registerOf(graph)
  const posts=['X','Facebook','LinkedIn'].map((site,i)=>
    site+' | IT-101 | Pine | Good service | /tenders.html#post-'+(i+1))
  const calls=['SR-101 | Delivery | wav | I understand. I will help by noon. Is that correct?']
  for(const [index,rows] of [['Alpha','Alpha','Beta'],['Gamma','Delta']].entries()){
    const approved:string[]=[]
    for(;;){
      const batch=register ? registerLines(rows.map((name,i)=>[
        ...register.fields.map(f=>f.type==='number'?String(i+index):name),crypto.randomUUID(),
      ])) : rows
      const run=evaluate(graph,batch,undefined,approved,index?[...posts].reverse():[...posts,posts[0]],
        index?calls:[...calls,calls[0]])
      if(!run.waiting){
        if(run.order.length!==graph.nodes.length)throw Error('INVALID_PROPOSAL')
        break
      }
      if(run.lines.length||approved.includes(run.waiting))throw Error('INVALID_PROPOSAL')
      approved.push(run.waiting)
    }
  }
}

export async function buildPipProject(project:PipRequest, vi:boolean, signal:AbortSignal) {
  const started=Date.now()/1000
  const {device}=await browserInventory()
  const result=await request<BuiltProject|{clarify:string}>('learn/project',{
    project:project.id, brief:project.brief, ticket:project.ticket, language:vi?'vi':'en', input_reports:!!account,
    device,...planningRecipes(),
  },signal)
  if('clarify' in result)return result
  const {factory,spec,skills,checkpoints}=result
  if(factory.phase!=='TESTED'||checkpoints.length!==count-1||issue(spec))throw Error('INVALID_PROPOSAL')
  // Bind Studio's sample inputs and validate the actual Factory graph before saving the version.
  for(const node of factory.graph.nodes){
    const {skill}=node.data
    node.data={...block(skill,0,0).data,...node.data}
  }
  if(factory.table)checkGraph(factory.graph)
  else probeGraph(factory.graph)
  if(needsInput(skills))inputKinds(factory.graph)
  else if(!factory.table) packageTool(spec,project.id,1)
  const time=Date.now()/1000
  const revision:Revision={
    spec,request:project.brief,started,factory,intent:result.intent,
    checkpoints:[...checkpoints.map(offset=>Math.min(time,started+offset)),time],
  }
  const session:Session={
    id:project.id,kind:'agent',automatic:true,deskSince:time,skills,versions:[revision],
    messages:[
      {role:'You',text:project.brief,version:1,time:started},
      {role:'Query',text:result.reply|| (vi?'Mình đã tạo agent.':'Your agent is ready.'),version:1,time},
    ],
  }
  const created=result.created_skills??[]
  if(created.some(r=>!validRecipe(r)||!factory.graph.nodes.some(n=>equal(n.data.recipe,r))))
    throw Error('INVALID_PROPOSAL')
  return {session,created}
}

export function projectAnswer(session:Session, ...args:Parameters<AccountStore['assist']>) {
  const [,prompt,lang,mode,canvas,partner]=args
  if(mode==='suggest'&&canvas&&(!account||session.versions[0]?.factory)){
    const current=session.versions.at(-1)
    if(!partner||!current||current.factory?.table)return
    return request<Awaited<ReturnType<AccountStore['assist']>>>('learn/project/chat',{
      mode,goal:maskLocal(current.request),title:maskLocal(current.spec.title),intent:current.intent,
      fields:current.spec.fields.map(f=>maskLocal(f.name)),prompt,lang,canvas,proactive:true,
    },partner.signal)
  }
  if(!session.versions[0]?.factory || mode!=='ask')return account?.assist(...args)
  const revision=session.versions.at(-1)
  if(!canvas||!revision)return
  // Keep prior turns with Pip, outside the shared account's mutation log.
  return request<Awaited<ReturnType<AccountStore['assist']>>>('learn/project/chat',{
    mode,goal:revision.request,table:revision.factory?.table,title:revision.spec.title,fields:revision.spec.fields.map(f=>f.name),
    intent:revision.intent,
    ...pipMemory(session.id,session.messages),
    prompt,lang,canvas,proactive:!!partner,focus:partner?.focus,
  },partner?.signal)
}
