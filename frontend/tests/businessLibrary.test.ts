import { afterEach, expect, it, vi } from 'vitest'
import { businessLibrary, searchLibrary, studioExample, type Registry } from '../src/features/studio/assistant/businessLibrary'
import { stageStarter, takeStarter } from '../src/features/studio/assistant/queryProject'
import { skillGroups } from '../src/features/studio/skillCatalog'

const t = (vi: string) => vi
function registry(): Registry {
  const keys = skillGroups([]).flatMap(g => g.items.filter(key => typeof key === 'string'))
  const common = {description:'playbook', sources:[], requires:[]}
  return {
    business: {
      'invoice-reconciliation': {...common,runtime:'sheet',sources:['orders']},
      'table-analysis': {...common,runtime:'sheet'},
      'studio-workflow': {...common,runtime:'studio'},
    },
    sources: {orders:{},incidents:{}},
    execution: {
      studio: Object.fromEntries([...keys,'output'].map(key => [key,'step'])),
      sheet: Object.fromEntries(['select','compute','filter','sort'].map(id => [id,{id,usage:'step'}])),
    },
  }
}

afterEach(() => {vi.useRealTimers(); vi.unstubAllGlobals()})

it('resolves templates to the existing tool catalog, without new native tools', () => {
  const r = registry()
  const {business,templates,approved} = businessLibrary(r,t)
  expect(business.map(x => x.id)).toEqual(Object.keys(r.business))
  expect(templates).toHaveLength(3)
  expect(approved).toEqual([])
  const keys = skillGroups([]).flatMap(g => g.items)
  for (const item of [...templates,...business]) {
    expect(new Set(item.tools).size).toBe(item.tools.length)
    for (const tool of item.tools) expect(keys.filter(k=>k===tool)).toHaveLength(1)
  }
  const doc = searchLibrary({business,templates,approved},'ocr',t)
  expect(doc.templates.flatMap(x=>x.tools)).toEqual(['ocr','informationExtraction'])
  expect(searchLibrary({business,templates,approved},'doi chieu',t).business).toHaveLength(1)
})

it('never offers a missing playbook, source, operation or unavailable VNPT template', () => {
  const r=registry()
  delete r.business['studio-workflow']
  delete r.sources.orders
  delete r.execution.sheet.sort
  delete r.execution.studio.ocr
  const {business,templates} = businessLibrary(r,t)
  expect(business).toHaveLength(2)
  expect(business.every(item=>!item.sample)).toBe(true)
  expect(templates.map(x=>x.id)).not.toContain('document-fields')
})

it('executes Studio previews with the existing graph runner and pauses at review', () => {
  const {business,templates}=businessLibrary(registry(),t)
  const results=[...business,...templates].flatMap(x => x.sample && 'graph' in x.sample ? [studioExample(x.sample.graph)] : [])
  expect(results.map(x=>x.waiting)).toEqual([true,false,false,false])
  expect(results[0].rows.length).toBeGreaterThan(0)
  expect(results[1].rows.join(' ')).toContain('INV-72')
})

it('keeps approved computations separate from Studio tools and business playbooks', () => {
  const r=registry()
  r.generated=[{id:'g-1',name:'SLA',source:'incidents',inputs:['acknowledged'],output:'delay',purpose:'Check delay'}]
  const {approved,business}=businessLibrary(r,t)
  expect(approved).toHaveLength(1)
  expect(approved[0].prompt).toContain('SLA')
  expect(approved[0].tools).toEqual([])
  expect(approved[0].sample).toBeUndefined()
  expect(business).toHaveLength(3)
})

it('opens editable prompts once, scoped to the current account and a short-lived reference', () => {
  const data=new Map<string,string>()
  vi.useFakeTimers()
  vi.stubGlobal('sessionStorage',{getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,v:string)=>data.set(key,v),removeItem:(key:string)=>data.delete(key)})
  const first=stageStarter('private draft')
  expect(first).not.toContain('draft')
  expect(takeStarter('wrong')).toBe('')
  data.set('atomix.demo.session','an.tm@acb.example')
  expect(takeStarter(first)).toBe('')
  data.clear()
  const second=stageStarter('new draft')
  expect(takeStarter(second)).toBe('new draft')
  expect(takeStarter(second)).toBe('')
  const expired=stageStarter('older draft')
  vi.advanceTimersByTime(61_000)
  expect(takeStarter(expired)).toBe('')
})
