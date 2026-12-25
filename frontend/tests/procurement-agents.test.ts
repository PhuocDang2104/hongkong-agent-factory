import { expect, it } from 'vitest'
import { evaluate, requireApproval, checkGraph } from '../src/features/studio/pipeline'
import { procurementWorkflow } from '../src/features/studio/procurementWorkflows'
import { tenderLines, type Notice } from '../src/features/studio/tenderBoard'
import { decideReview, executeCanvas, initialRecord, type Desk } from '../src/features/studio/operations'
import { starter } from '../src/features/studio/factory'
import { resultLine } from '../src/features/studio/recordCopy'
import { summaryDocument } from '../src/features/studio/summaryDocument'

const graph = procurementWorkflow('acb-tenders')!
const notice = (reference:string, days:number, state='Open'):Notice => ({
  reference, days, state, title:'Logistics', action:'Confirm bid',
  source:'https://atoms-vnpt.duckdns.org/tenders.html#notice-1',
})
const data = tenderLines([
  notice('IT-102',7),notice('IT-103',8),notice('IT-104',0,'Closed'),notice('IT-105',2,'Cancelled'),
  notice('IT-101',1),notice('IT-101',1),
])

it('ranks, deduplicates, excludes inactive or late bids and retains each source', () => {
  expect(data).toHaveLength(5)
  const result = evaluate(graph,[],undefined,[],data)
  expect(result.lines).toHaveLength(2)
  expect(result.lines[0]).toContain('IT-101')
  expect(result.lines[1]).toContain('IT-102')
  expect(result.lines.every(line=>line.includes('tenders.html#notice-1'))).toBe(true)
  expect(evaluate(graph,[],undefined,[],[]).lines).toEqual([])
})

it('SmartVoice → distinct calls → sentiment → follow-up owners → summary', () => {
  const calls = procurementWorkflow('acb-calls')!
  expect(checkGraph(calls)).toEqual(['stt','unique','sentiment','filter','conversationSummary','output'])
  const first = evaluate(calls)
  expect(first.values.stt).toHaveLength(7)
  expect(first.values.unique).toHaveLength(6)
  expect(first.lines).toHaveLength(3)
  expect(first.lines.join(' ')).toMatch(/SR-118.*Infrastructure.*SR-120.*Field service.*SR-122.*IT support/)
  expect(evaluate(calls).lines).toEqual(first.lines)
  expect(resultLine(first.lines[0], 'report', false)).toMatch(/^SR-118 · Network activation failed/)
})

it('labels deadlines in the active language and preserves only approved source links in HTML', () => {
  const lines = evaluate(graph,[],undefined,[],data).lines
  const entry = {at:1000, version:1, trigger:'Run', action:'report' as const, next:'', lines,
    summary:'Apify · cached · 5 notices · Workflow output 2'}
  expect(resultLine(lines[0], 'report', true)).toContain('Còn 1 ngày')
  expect(resultLine(lines[0], 'report', false)).toContain('Due in 1 day —')
  const file = {entry,title:'Tender Radar',vi:false}
  const report = summaryDocument(file,'https://studio.example').html
  expect(report).toContain('href="https://studio.example/tenders.html#notice-1"')
  expect(report).not.toContain('Tài liệu · Case =')
  expect(summaryDocument({...file,vi:true},'https://studio.example').html).toContain('5 tin mời thầu')
  const unsafe = {...entry,lines:[lines[0].replace('atoms-vnpt.duckdns.org','elsewhere.example')]}
  expect(summaryDocument({...file,entry:unsafe},'https://studio.example').html).not.toContain('<a href')
})

it('a review uses the captured Actor edition and subsequent runs use fresh rows', () => {
  const desk:Desk = {id:'acb-tenders', version:1, session:{...starter,id:'acb-tenders',kind:'agent'}, index:1, title:'Tender Radar'}
  const state = initialRecord(desk)
  const held = requireApproval(graph, 'filter')
  const result = executeCanvas(desk,state,held,100,undefined,{label:'Apify',lines:data})
  expect(result.receipt.status).toBe('REVIEW')
  const pendingReview = result.pendingReview!
  const approval = decideReview([desk], {[desk.id]:{...state,pendingReview}},desk.id,pendingReview.id,true,101)
  expect(approval.result?.lines).toHaveLength(2)
  const next = executeCanvas(desk,approval.records[desk.id],graph,102,undefined,{label:'Apify',lines:[]})
  expect(next.result?.lines).toEqual([])
})
