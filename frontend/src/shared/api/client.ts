import type { components } from '../generated/api'
export type Schema = components['schemas']
export type Preferences = Schema['Preferences']
export type Graph = Schema['Graph']
export type View = Preferences['view']
export type Theme = Preferences['theme']
export type User = { id: string; name: string; role: string; csrf: string; preferences: Partial<Preferences> }
export type Agent = {
  id: string
  desk_id: string
  name: string
  creator: string
  version: number
  spec: { role: string; owner: string; tools: string[] }
  offer?: { id: string; status: string; scope: string; expires_at?: string }
}
export type Case = {
  case_ref: string
  alias: string
  desk_id: string
  state: string
  version: number
  case_version: number
  dataset: string
  approval_id: string | null
  receipt_id: string | null
  checklist_id: string | null
  brief_id: string | null
  reason: string | null
  updated_at: string
  deadline?: string | null
}
export type Log = {
  seq: number
  kind: string
  data: { case_ref: string; reason?: string; from_desk?: string; to_desk?: string; approval_id?: string }
  created_at: string
}
export type Snapshot = {
  run_id: string
  deployment_id: string
  workflow_id: string
  last_seq: number
  created_at: string
  cases: Case[]
  events: Log[]
}
export type Ticket = {
  id: string
  case_ref: string
  alias: string
  run_id: string
  case_version: number
  version: number
  draft_hash: string
  expires_at: string
  status: string
  body: string
  creator: string
  documents: { kind: string; id: string }[]
  required: string[]
  can_edit: boolean
  can_decide: boolean
  reason?: string
  receipt_id?: string
  brief_id?: string
  checklist_id?: string
}
export type Trial = {
  passed: boolean
  cases: { case_ref: string; actual: string; expected: string; skipped: string[]; missing: string[] }[]
}
export type Workflow = {
  workflow_id: string
  name: string
  version: number
  digest: string
  status: string
  graph: Graph
  layout: Record<string, { x: number; y: number }>
  report: { passed: boolean; report: Trial } | null
  deployment: { id: string } | null
}
export type Proposal = {
  graph?: Graph
  question?: string
  template_id?: Schema['Create']['template_id']
  agents?: string[]
  diff?: string[]
  permissions?: string[]
  cost?: string
}
export type Answer = {
  answer: string
  citations: { label: string; url: string }[]
  allowed_actions: string[]
  case_ref?: string
  case_version?: number
  approval_id?: string
}
export class ApiError extends Error {
  constructor(
    public status: number,
    code: string,
    public node?: string,
  ) {
    super(code)
  }
}
let csrf = ''
let locked = false
export function protect(value: boolean) {
  locked = value
}
export function authorize(value: string) {
  if (!value || value !== csrf) pending.clear()
  csrf = value
}
export function expired() {
  authorize('')
  window.dispatchEvent(new Event('expired'))
}
const pending = new Map<string, string>()
export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
  etag?: number,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = {}
  const signature = JSON.stringify([method, path, body, etag])
  if (method !== 'GET') {
    if (locked && path !== '/session/logout') throw new Error('STALE_DATA')
    const key = pending.get(signature) ?? crypto.randomUUID()
    pending.set(signature, key)
    Object.assign(headers, {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
      'Idempotency-Key': key,
    })
    if (etag !== undefined) headers['If-Match'] = String(etag)
  }
  const res = await fetch('/api/v1' + path, {
    method,
    headers,
    body: JSON.stringify(body),
    signal,
    cache: 'no-store',
  })
  if (res.status === 403 || res.status === 401) {
    pending.clear()
    expired()
  }
  const data = await res.json()
  if (res.status < 500) pending.delete(signature)
  if (!res.ok) throw new ApiError(res.status, data.code ?? 'REQUEST_FAILED', data.node_id)
  return data as T
}
export async function job<T>(path: string, body: unknown, signal?: AbortSignal) {
  const { job_id } = await api<{ job_id: string }>(path, body, 'POST', undefined, signal)
  for (let n = 0; n < 100; n++) {
    const reply = await api<{ status: string; result: T & { error?: string } }>(
      '/jobs/' + job_id,
      undefined,
      'GET',
      undefined,
      signal,
    )
    if (reply.status === 'DONE') return reply.result
    if (reply.status === 'FAILED') throw new Error(reply.result.error)
    await new Promise((resolve) => setTimeout(resolve, 450))
  }
  throw new Error('TIMEOUT')
}
