import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { enterpriseEnabled } from './deployment'

export type Fields = Record<string, unknown>
export type Kind = 'web' | 'tracker' | 'nudger' | 'documents' | 'ledger'
export type Step = { id: string; skill: string; config: Fields }
export type Workflow = { kind: Kind; nodes: Step[]; edges: {source:string; target:string; port:string}[] }
export type Job = {
  id:string; desk_id:string; kind:Kind; title:string; version:number; phase:string; query:string
  without_llm:boolean; offline:boolean; observations:string[]; persona:Fields; plan:Fields; workflow:Workflow | null; reports:Fields
  artifacts:Fields; model:Fields
}
export type Desk = {
  id:string; title:string; kind:Kind; active_release_id:string|null
  releases:{id:string; version:number; digest:string}[]; schedule:string|null; next_desk_id:string|null; timezone:string
}
export type Run = {
  at:string; trigger:string; job_id:string
  id:string; desk_id:string; release_id:string; kind:Kind; status:string
  mode:string; model_calls:number; latency_ms:number; next_run_id?:string; parent_id?:string
  model?:{model:string;summary:string}
  result:Fields & { rows?:Fields[]; drafts?:Fields[]; evidence?:Fields[] }
}
export type Approval = {
  id:string; run_id:string; status:string; channel:string; target:string; subject:string; body:string
  case_ref:string; revision:string
}
type FactoryEvent = { id:number; job_id:string; department?:string; role:string; status:string; artifact:unknown; at:string }
export type CatalogSkill = {
  skill:string; title:string; tool:string; inputs:string[]; output:string; model:string; mode:string; config:Fields
  provider?:string; adapter?:string; can_derive?:boolean
}
type Snapshot = {
  departments?:Record<string,{name:string;tasks:Record<string,string>}>
  jobs:Job[]; desks:Desk[]; runs:Run[]; approvals:Approval[]; events:FactoryEvent[]
  receipts?:{id:string;mode:string;at:string}[]
  skills:{id:string; skill:string; title:string; config:Fields}[]; catalog:CatalogSkill[]; gateway:{mode:string; model:string}
}

export const endpoint = '/api/v1'

export async function request<T>(path:string, options:RequestInit = {}): Promise<T> {
  const response = await fetch(endpoint + path, { cache:'no-store', credentials:'same-origin', ...options })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const reason = typeof data?.detail === 'string' ? data.detail : 'Request failed'
    throw new Error([response.status, data?.node, reason].filter(Boolean).join(' · '))
  }
  return data
}
export const explain = (e:unknown) => e instanceof Error ? e.message : 'Connection unavailable'
const byRecency = (a:FactoryEvent, b:FactoryEvent) => b.id - a.id

/** One server-side workspace and one active stream for Query, Canvas, Activity and 3D.
 * No browser storage and no fallback to local studio mutations. */
export function useEnterprise(openCanvas:(query?:boolean) => void, closePanel:() => void, showAgents:()=>void) {
  const [data, load] = useState<Snapshot>()
  const [selected, select] = useState<string>()
  const [error, report] = useState('')
  const [offline, fail] = useState('')
  const [busy, wait] = useState(false)
  const [stream, connect] = useState(false)
  const [active, activate] = useState(false)
  const [input, write] = useState('')
  const [review, reviewRun] = useState('')
  const [draft, edit] = useState<{job:string; version:number; workflow:Workflow; query?:string}>()
  const inflight = useRef(false)
  const generation = useRef(0)
  const job = data?.jobs.find(j => j.id === selected)
  const events = data?.events.filter(e => e.job_id === selected).sort(byRecency) ?? []
  const activity = (id:string) => {
    const status = events.find(e => e.role.toLowerCase() === id)?.status
    if (!status) return 'Idle'
    if (status === 'RUNNING') return 'Working'
    if (['DONE','APPLIED','OK','NO_CHANGE'].includes(status)) return 'Done'
    if (status === 'WAITING') return 'Waiting'
    return 'Stopped'
  }

  const reload = useCallback(async () => {
    const id = ++generation.current
    try {
      const fresh = await request<Snapshot>('/workspace',{signal:AbortSignal.timeout(15000)})
      if (id !== generation.current) return
      load(fresh)
      fail('')
    } catch(e) {
      if (id === generation.current) fail(explain(e))
    }
  }, [])
  useEffect(() => {
    if (!enterpriseEnabled) return
    void reload()
    const disconnected = () => fail('Connection unavailable')
    const update = () => { if (!document.hidden && !inflight.current) void reload() }
    const timer = window.setInterval(update, 30000)
    window.addEventListener('online', update)
    window.addEventListener('offline', disconnected)
    document.addEventListener('visibilitychange', update)
    return () => {
      generation.current++
      clearInterval(timer)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', disconnected)
      document.removeEventListener('visibilitychange', update)
    }
  }, [reload])
  const watch = active && job?.id
  useEffect(() => {
    connect(false)
    if (!watch) return
    const source = new EventSource(endpoint + '/jobs/' + encodeURIComponent(watch) + '/events')
    source.onopen = () => connect(true)
    source.onerror = () => connect(false)
    source.onmessage = ({data:line}) => {
      const event:FactoryEvent = JSON.parse(line)
      if (event.job_id !== watch) return
      load(old => !old || old.events.some(e => e.id === event.id && e.job_id === watch) ? old
        : {...old, events:[event, ...old.events].slice(0, 1000)})
    }
    return () => source.close()
  }, [watch])

  function open(id?:string, focusCanvas=true, query=true) {
    if (draft && draft.job !== id && !window.confirm('Discard the unsaved workflow preview?')) return
    if (draft?.job !== id) edit(undefined)
    select(id)
    write('')
    report('')
    activate(true)
    if (focusCanvas) openCanvas(query)
  }
  async function mutate<T = Job>(path:string, body:Fields, version?:number):Promise<T | undefined> {
    if (inflight.current || !data || offline) return
    inflight.current = true
    report('')
    wait(true)
    try {
      return await request<T>(path, {
        method:version === undefined ? 'POST' : 'PUT',
        headers:{ 'Content-Type':'application/json', ...(version === undefined ? {} : {'If-Match':String(version)}) },
        body:JSON.stringify(body),
      })
    } catch(e) {
      report(explain(e))
    } finally {
      await reload()
      inflight.current = false
      wait(false)
    }
  }
  function showCanvas() {
    openCanvas()
    if (matchMedia('(max-width: 1040px)').matches) closePanel()
  }
  return {
    data, job, events, busy, error, offline, reload, mutate, active, open, stream, input, write,
    review, reviewRun, showCanvas, close:() => activate(false), locked:busy || !!offline || !data,
    draft, edit, activity, showAgents,
  }
}

export const Enterprise = createContext<ReturnType<typeof useEnterprise> | null>(null)
export function useServer() {
  const server = useContext(Enterprise)
  if (!server) throw Error('Enterprise requires a Studio workspace')
  return server
}
