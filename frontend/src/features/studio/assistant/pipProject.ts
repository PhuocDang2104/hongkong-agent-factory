import { type Definition, issue } from '../composer'
import { type Revision, type Session, count, packageTool } from '../factory'
import { block, checkGraph, type Choice } from '../pipeline'
import { inputKinds, needsInput } from '../inputReport'
import { request } from '../recorder/flow'
import { account, type AccountStore } from '../shared'
import { maskLocal } from '../supplier/privacy'
import { projectChat } from '../conversation'
import { exchanges, recentHistory, replyChars } from './history'
import type { PipRequest } from './queryProject'

type BuiltProject = {
  factory: NonNullable<Revision['factory']>
  spec: Definition
  skills: Choice[]
  checkpoints: number[]
  reply: string
}

export async function buildPipProject(project:PipRequest, vi:boolean, signal:AbortSignal) {
  const started=Date.now()/1000
  const result=await request<BuiltProject|{clarify:string}>('learn/project',{
    project:project.id, brief:project.brief, approval:project.approval, language:vi?'vi':'en', input_reports:!!account,
  },signal)
  if('clarify' in result)return result
  const {factory,spec,skills,checkpoints}=result
  if(factory.phase!=='TESTED'||checkpoints.length!==count-1||issue(spec))throw Error('INVALID_PROPOSAL')
  // Bind Studio's sample inputs and validate the actual Factory graph before saving the version.
  for(const node of factory.graph.nodes){
    const {skill}=node.data
    node.data={...block(skill,0,0).data,...node.data}
  }
  checkGraph(factory.graph)
  if(needsInput(skills))inputKinds(factory.graph)
  else if(!factory.table) packageTool(spec,project.id,1)
  const time=Date.now()/1000
  const revision:Revision={
    spec,request:project.brief,started,factory,
    checkpoints:[...checkpoints.map(offset=>Math.min(time,started+offset)),time],
  }
  const session:Session={
    id:project.id,kind:'agent',automatic:true,deskSince:time,skills,versions:[revision],
    messages:[
      {role:'You',text:project.brief,version:1,time:started},
      {role:'Query',text:result.reply|| (vi?'Mình đã tạo agent.':'Your agent is ready.'),version:1,time},
    ],
  }
  return {session}
}

export function projectAnswer(session:Session, ...args:Parameters<AccountStore['assist']>) {
  const [,prompt,lang,mode,canvas,partner]=args
  if(!session.versions[0]?.factory || mode!=='ask')return account?.assist(...args)
  const revision=session.versions.at(-1)
  if(!canvas||!revision)return
  // Keep prior turns with Pip, outside the shared account's mutation log.
  const conversation=projectChat(session.id).flatMap(turn=>[
    {role:'You',text:turn.user},{role:'Query',text:turn.reply},
  ])
  return request<Awaited<ReturnType<AccountStore['assist']>>>('learn/project/chat',{
    goal:revision.request,table:revision.factory?.table,title:revision.spec.title,fields:revision.spec.fields.map(f=>f.name),
    history:recentHistory([...conversation,...session.messages].slice(-2*exchanges)
      .map(m=>({role:m.role,text:maskLocal(m.text.slice(0,replyChars))})),2*exchanges),
    prompt,lang,canvas,proactive:!!partner,focus:partner?.focus,
  },partner?.signal)
}
