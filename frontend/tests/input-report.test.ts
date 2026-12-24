import { expect, it } from 'vitest'
import { inputKinds, inputWorkflow, type ReportTable } from '../src/features/studio/inputReport'
import { executeCanvas, decideReview, initialRecord, execute, desksFor } from '../src/features/studio/operations'
import { summaryDocument } from '../src/features/studio/summaryDocument'
import { advance, count, starter, type Session } from '../src/features/studio/factory'
import { readSource } from '../src/features/studio/readSource'

const table:ReportTable={columns:['Vendor','Total'],rows:[{cells:['Cedar','12'],evidence:'<script>Cedar 12</script>'}],summary:'Cedar & Co',model:'test'}
let agent:Session={...starter,id:'receipt-test',kind:'agent',skills:['imageInput','textInput','tableReport']}
for(let i=0;i<count;i++)agent=advance(agent,i+1)
const desk=desksFor([agent])[0]
const state=initialRecord(desk)
const graph=inputWorkflow(desk.session.skills!)
it('accepts either input and never auto-runs placeholder data',()=>{
  expect(desk.version).toBe(1)
  expect(inputKinds(graph)).toEqual(['imageInput','textInput'])
  expect(()=>execute([desk],{[desk.id]:{...state,due:1}},desk.id,1,true)).toThrow(/input/i)
  expect(()=>execute([desk],{},desk.id,1)).toThrow(/input/i)
  expect(executeCanvas(desk,state,graph,1).receipt.status).toBe('FAILED')
  expect(()=>inputKinds({...graph,edges:graph.edges.slice(1)})).toThrow()
})
it('renders only escaped report values in a portable HTML table',()=>{
  const {receipt}=executeCanvas(desk,state,graph,1,table)
  expect(receipt.status).toBe('COMPLETED')
  const {html}=summaryDocument({entry:receipt,vi:false,title:'Report'},'https://atoms.example')
  expect(html).toContain('<td>Cedar</td>')
  expect(html).toContain('Cedar &amp; Co')
  expect(html).not.toContain('<script>')
})
it.each([true,false])('publishes a gated report only on approval %s',approve=>{
  const gated=inputWorkflow(['imageInput','hitl'])
  const {receipt,pendingReview}=executeCanvas(desk,state,gated,1,table)
  expect(receipt.status).toBe('REVIEW')
  expect(receipt.table).toBeUndefined()
  const result=decideReview([desk],{[desk.id]:{...state,pendingReview}},desk.id,pendingReview!.id,approve,2)
  expect(result.records[desk.id].history[0].table).toEqual(approve?table:undefined)
})
it('reads Vietnamese CSV and rejects binary, empty and fake image files',async()=>{
  const read=(value:string,image=false)=>readSource(new File([value],image?'test.png':'test.csv',{type:'image/png'}),image,new AbortController().signal,()=>{})
  expect(await read('Mục,Giá')).toBe('Mục,Giá')
  await expect(read('')).rejects.toThrow()
  await expect(read('abc\0')).rejects.toThrow()
  await expect(read('fake',true)).rejects.toThrow()
})
