import { scoped } from '../employee'
import { maskLocal } from '../supplier/privacy'

export type Discovery = {stage:'clarify'|'ready';choices:string[];brief:string}
export type QueryProject = {id:string;brief?:string}

const key = () => scoped('atoms.pa.query.pending')
const lifetime = 30 * 60 * 1000
const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export const projectUrl = (language:string,id:string) =>
  '/?view=canvas&lang='+language+'&project='+encodeURIComponent(id)

// Nothing in a shared URL authorizes a prompt. A tab can have one outstanding
// transfer, created only after the person has reviewed the text.
export function prepareProject(value:string) {
  const brief = maskLocal(value.trim())
  if(!brief || brief.length>700) throw Error('Invalid brief')
  const id = crypto.randomUUID()
  sessionStorage.setItem(key(),JSON.stringify({id,brief,expires:Date.now()+lifetime}))
  return {id,brief}
}

export function projectFromRoute(): QueryProject | undefined {
  const id = new URLSearchParams(location.search).get('project')
  if(!id || !validId.test(id))return
  try {
    const pending = JSON.parse(sessionStorage.getItem(key())??'null')
    if(pending?.id===id && pending.expires>Date.now() && typeof pending.brief==='string'
      && pending.brief.trim() && pending.brief.length<=700) return {id,brief:pending.brief}
  } catch { /* An existing project can be opened even if storage is blocked. */ }
  return {id}
}

export function finishTransfer(id:string) {
  try {
    if(JSON.parse(sessionStorage.getItem(key())??'null')?.id===id) sessionStorage.removeItem(key())
  } catch { /* Selecting an existing project never replays a transfer. */ }
}
