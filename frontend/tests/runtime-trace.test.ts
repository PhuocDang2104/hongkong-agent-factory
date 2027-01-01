import { expect, it, vi } from 'vitest'
import { starter } from '../src/features/studio/factory'
import { requireApproval } from '../src/features/studio/pipeline'
import { decideReview, defaultWorkflow, desksFor, execute, initialRecord } from '../src/features/studio/operations'
import { committedTraces, NodeLog, traceLink } from '../src/features/studio/runtimeTrace'

const api=vi.hoisted(()=>vi.fn())
vi.mock('../src/features/studio/deployment',async importOriginal=>({
  ...await importOriginal<typeof import('../src/features/studio/deployment')>(),recorderEnabled:true,
}))
vi.mock('../src/features/studio/recorder/flow',async importOriginal=>({
  ...await importOriginal<typeof import('../src/features/studio/recorder/flow')>(),request:api,
}))

const base='https://traces.example.test/project/qa/traces'
const trace='f'.repeat(32)
const desks=desksFor([starter])
const desk=desks[0]
const record=initialRecord(desk)
const id=desk.id

it('publishes once after commit and continues the trace after the approval survives a reload',async()=>{
  api.mockImplementation(async path=>path.endsWith('/links')?{base,capture:true,links:{}}:{trace})
  const graph=requireApproval(defaultWorkflow(desk,record),'unique')
  const before={[id]:{...record,workflow:graph}}
  const waiting=execute(desks,before,id,100)
  const pending=waiting[id].pendingReview!
  const key=pending.traceRun!
  expect(key).toMatch(/^[0-9a-f]{32}$/)
  expect(waiting[id].history[0].traceRun).toBe(key)
  const confirmed=committedTraces(before,waiting)
  expect(api).not.toHaveBeenCalled()
  confirmed()
  expect(await traceLink(key)).toBe(base+'/'+trace)
  const first=api.mock.calls.at(-1)![1]
  expect(first.status).toBe('REVIEW')
  expect(first.steps.at(-1)).toMatchObject({node:pending.node,outcome:'waiting',inputs:pending.rows,outputs:[]})
  const loaded=structuredClone(waiting)
  const next=decideReview(desks,loaded,id,pending.id,true,110).records
  committedTraces(loaded,next)()
  expect(await traceLink(next[id].history[0].traceRun!)).toBe(base+'/'+trace)
  const final=api.mock.calls.at(-1)![1]
  expect(final.runtime.run_id).toBe(key)
  expect(final.steps[0]).toMatchObject({node:pending.node,outcome:'approved',outputs:pending.rows})
  expect(final.steps.at(-1).outputs).toEqual(next[id].history[0].lines)
  expect(api.mock.calls.filter(([path])=>path.endsWith('/report'))).toHaveLength(2)
  expect(JSON.stringify(next)).not.toContain('duration_us')
})

it('keeps private rows out of transport and makes telemetry failure independent from a committed run',async()=>{
  api.mockClear()
  const log=new NodeLog(true)
  log.begin('file','imageInput',['synthetic-private-file'])
  log.end(['synthetic-private-results'])
  const receipt={at:200,trigger:'Canvas',action:record.settings.action,version:1,summary:'done',lines:['ok'],next:''}
  log.attach(desk,receipt)
  const state={...record,history:[receipt]}
  api.mockImplementation(async path=>{
    if(path.endsWith('/report'))throw Error('export unavailable')
    return {base,capture:true,links:{}}
  })
  committedTraces({},{[id]:state})()
  expect(await traceLink((receipt as {traceRun?:string}).traceRun!)).toBeUndefined()
  const sent=api.mock.calls.find(([path])=>path.endsWith('/report'))![1]
  expect(JSON.stringify(sent)).not.toContain('synthetic-private')
  expect(sent.steps[0]).toMatchObject({input_count:1,output_count:1,inputs:[],outputs:[]})
  expect(state.history[0].lines).toEqual(['ok'])
  expect(await traceLink('javascript:alert(1)')).toBeUndefined()
})
