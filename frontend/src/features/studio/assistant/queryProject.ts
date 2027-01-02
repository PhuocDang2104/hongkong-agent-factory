import { scoped } from '../employee'
import type {ExecutionPlan} from './execution'
import { maskLocal } from '../supplier/privacy'

export type TableApproval = {
  design:{business:string;title:string;source:string;required:string[];steps:{skill:string;args:string[]}[]}
  digest:string
}
export type GeneratedSkill = {
  id:string;hash:string;code:string;failures:string[];actual:(string|number)[]
  contract:{name:string;purpose:string;inputs:string[];output:string;kind:'text'|'number'
    examples:{inputs:string[];expected:string}[]}
}
export type TableReview = {
  generated?:GeneratedSkill;reused?:string
  approval:TableApproval;total:number;count:number;exceptions:number;columns:string[]
  example:Record<string,string|number>[]
}
export type Discovery = {execution?:ExecutionPlan;ticket?:string;language?:'vi'|'en';expires?:number;review?:TableReview;stage:'clarify'|'ready';choices:string[];brief:string}
type Ref = {id:string|null;version:number}
export type Recording = {draft:Ref;job:Ref;digest:string}
export type PipRequest = {ticket?:string;id:string;brief:string;turn:string}
export type QueryProject = {ticket?:string;id:string;brief?:string;recording?:Recording;turn?:string}
const recordingKey = (id:string) => scoped('atoms.query.recording.'+id)

const key = () => scoped('atoms.pa.query.pending')
const lifetime = 30 * 60 * 1000
// A Mirror request opened straight in Query. Matches BRIEF in workflow_assistant.py.
export const briefLimit = 16_000

// Keep one editable starter in this tab across the standalone Recorder navigation.
// The URL carries only a random reference. A link alone cannot supply an instruction.
const starterKey = () => scoped('atoms.pip.starter')
export function stageStarter(prompt: string) {
  const id = crypto.randomUUID()
  sessionStorage.setItem(starterKey(), JSON.stringify({id, prompt:maskLocal(prompt), expires: Date.now() + 60_000}))
  return id
}
export function takeStarter(id: string | null): string {
  if (!id) return ''
  try {
    const value = JSON.parse(sessionStorage.getItem(starterKey()) ?? 'null')
    if (value?.id !== id) return ''
    sessionStorage.removeItem(starterKey())
    return value.expires > Date.now() && typeof value.prompt === 'string' && value.prompt.length <= briefLimit ? value.prompt : ''
  } catch { return '' }
}

const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export const projectUrl = (language:string,id:string) =>
  '/?view=canvas&lang='+language+'&project='+encodeURIComponent(id)

// The chat UUID becomes the agent UUID, including on retry and in another tab.
export function preparePipProject(id:string,turn:string,value:string,ticket?:string):PipRequest {
  const brief=maskLocal(value.trim())
  if(!validId.test(id)||!turn||!brief||brief.length>briefLimit)throw Error('Invalid project')
  const project={id,turn,brief,...(ticket?{ticket}:{})}
  sessionStorage.setItem(key(),JSON.stringify({...project,expires:Date.now()+lifetime}))
  return project
}

// Nothing in a shared URL authorizes a prompt. A tab can have one outstanding
// transfer, created only after the person has reviewed the text.
export function prepareProject(value:string, recording?:Recording) {
  const brief = maskLocal(value.trim())
  if(!brief || brief.length>briefLimit) throw Error('Invalid brief')
  const id = crypto.randomUUID()
  // The project receives only references. Media, transcript and table data stay out of Query history.
  if(recording) sessionStorage.setItem(recordingKey(id),JSON.stringify({recording,brief,expires:Date.now()+lifetime*12}))
  else sessionStorage.setItem(key(),JSON.stringify({id,brief,expires:Date.now()+lifetime}))
  return {id,brief}
}

// A project link is a lookup in the current workspace. Only a locally
// staged transfer may create a project. The two ID domains differ.
export function resolveCanvasRoute(available: readonly string[]) {
  const ids = new URLSearchParams(location.search).getAll('project')
  if (!ids.length) return {kind:'blank'} as const
  if (ids.length !== 1 || !ids[0]) return {kind:'unavailable'} as const
  const id = ids[0]
  if (available.includes(id)) return {kind:'existing',id} as const
  const project = projectFromRoute()
  return project?.brief ? {kind:'transfer',project} as const : {kind:'unavailable'} as const
}

export function projectFromRoute(): QueryProject | undefined {
  const id = new URLSearchParams(location.search).get('project')
  if(!id || !validId.test(id))return
  try {
    const project = JSON.parse(sessionStorage.getItem(recordingKey(id))??'null')
    if(project?.expires>Date.now() && validId.test(project.recording?.draft?.id)
      && /^[a-f0-9]{64}$/.test(project.recording?.digest) && typeof project.brief==='string')
      return {id,brief:project.brief,recording:project.recording}
    if(project)sessionStorage.removeItem(recordingKey(id))
    const pending = JSON.parse(sessionStorage.getItem(key())??'null')
    if(pending?.id===id && pending.expires>Date.now() && typeof pending.brief==='string'
      && pending.brief.trim() && pending.brief.length<=briefLimit) {
      if(typeof pending.turn==='string'&&pending.turn)return {id,brief:pending.brief,turn:pending.turn,...(validId.test(pending.ticket)?{ticket:pending.ticket}:{})}
      return {id,brief:pending.brief}
    }
    if(pending?.expires<=Date.now())sessionStorage.removeItem(key())
  } catch { /* An existing project can be opened even if storage is blocked. */ }
  return {id}
}

export function finishTransfer(id:string, expected?:Pick<PipRequest,'ticket'|'turn'>) {
  try {
    const pending=JSON.parse(sessionStorage.getItem(key())??'null')
    if(pending?.id===id&&(!expected||(pending.turn===expected.turn&&pending.ticket===expected.ticket)))
      sessionStorage.removeItem(key())
  } catch { /* Selecting an existing project never replays a transfer. */ }
}
