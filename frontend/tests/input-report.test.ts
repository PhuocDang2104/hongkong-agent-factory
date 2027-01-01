import { expect, it } from 'vitest'
import { canApprove, optionalBlankGroups, inputKinds, inputWorkflow, type CellFinding, type ReportReview, type ReportTable } from '../src/features/studio/inputReport'
import { executeCanvas, decideReview, initialRecord, execute, desksFor } from '../src/features/studio/operations'
import { summaryDocument } from '../src/features/studio/summaryDocument'
import { advance, count, starter, type Session } from '../src/features/studio/factory'
import { readSource } from '../src/features/studio/readSource'

const proof:ReportReview={field_review_v2:true,reportRef:'report-1',revision:1,recordIds:['r1'],
  requiresReview:false,canApprove:true,sourceKind:'text',findings:[]}
const table:ReportTable={columns:['Vendor','Total'],rows:[{cells:['Cedar','12'],evidence:'<script>Cedar 12</script>'}],
  summary:'Cedar & Co',model:'test',review:proof}
let agent:Session={...starter,id:'receipt-test',kind:'agent',skills:['imageInput','textInput','tableReport']}
for(let i=0;i<count;i++)agent=advance(agent,i+1)
const desk=desksFor([agent])[0]
it('groups only unresolved optional display blanks with evidence in the current source rows',()=>{
  const row=(i:number,over:Partial<CellFinding>={}):CellFinding=>({
    recordId:'r'+i,column:1,status:'uncertain',reason:'possible_omission',excerpt:'Warehouse '+i,
    canBlank:true,impact:'display',suggestion:'',start:0,end:10,decidedAt:null,...over,
  })
  const entries=[row(1),row(2),row(3,{impact:'filter'}),row(4,{canBlank:false}),
    row(5,{suggestion:'15'}),row(6,{status:'corrected'}),row(7,{excerpt:''}),row(8),row(9,{column:0})]
  const candidate:ReportTable={...table,rows:entries.map((_,i)=>({cells:['',i===7?'12':''],evidence:'input'})),
    review:{...proof,requiresReview:true,canApprove:false,recordIds:entries.map(e=>e.recordId),findings:entries}}
  expect(optionalBlankGroups(candidate)).toEqual([[entries[0],entries[1]]])
  expect(optionalBlankGroups({...candidate,review:{...candidate.review!,field_review_v2:false}})).toEqual([])
  expect(optionalBlankGroups({...candidate,review:{...candidate.review!,requiresReview:false}})).toEqual([[entries[0],entries[1]]])
  expect(canApprove(candidate)).toBe(false)
})

const state=initialRecord(desk)
const graph=inputWorkflow(desk.session.skills!)
it('keeps explicit nonblank declarations through the upload agent build',()=>{
  const version=starter.versions[0]
  const spec={...version.spec,fields:[
    {name:'Code',type:'text' as const},
    {name:'Units',type:'number' as const,required:true},
    {name:'Region',type:'text' as const,required:false},
  ]}
  let created:Session={...agent,id:'mandatory-fields',versions:[{...version,spec,checkpoints:[]}]}
  for(let i=0;i<count;i++)created=advance(created,i+1)
  const revision=desksFor([created])[0].session.versions[0]
  expect(revision.error).toBeFalsy()
  expect(revision.checkpoints).toHaveLength(count)
  expect(revision.spec.fields.map(field=>field.required)).toEqual([undefined,true,false])
})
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
  const draft={...table,review:{...proof,requiresReview:true}}
  const {receipt,pendingReview}=executeCanvas(desk,state,gated,1,draft)
  expect(receipt.status).toBe('REVIEW')
  expect(receipt.table).toBeUndefined()
  const result=decideReview([desk],{[desk.id]:{...state,pendingReview}},desk.id,pendingReview!.id,approve,2)
  expect(result.records[desk.id].history[0].table).toEqual(approve?draft:undefined)
})
it('blocks unresolved, missing and inconsistent evidence before running a report',()=>{
  const suspect:ReportReview={...proof,findings:[{column:1,recordId:'r1',status:'uncertain',start:0,end:8,
    reason:'possible_omission',excerpt:'Cedar 12',suggestion:'',canBlank:false,impact:'filter',decidedAt:null}]}
  for(const review of [undefined,suspect,{...proof,recordIds:[]},{...proof,canApprove:false}]){
    const draft={...table,review}
    expect(canApprove(draft)).toBe(false)
    const {receipt,result}=executeCanvas(desk,state,graph,1,draft)
    expect(receipt.status).toBe('FAILED')
    expect(receipt.table).toBeUndefined()
    expect(result).toBeUndefined()
  }
})
it('preserves decline for a restored legacy review and refuses approval',()=>{
  const gated=inputWorkflow(['imageInput','hitl'])
  const {pendingReview}=executeCanvas(desk,state,gated,1,{...table,review:{...proof,requiresReview:true}})
  const old={...pendingReview!,table:{...table,review:undefined}}
  const records={[desk.id]:{...state,pendingReview:old}}
  expect(()=>decideReview([desk],records,desk.id,old.id,true,2)).toThrow()
  const result=decideReview([desk],records,desk.id,old.id,false,2)
  expect(result.records[desk.id].history[0].status).toBe('REJECTED')
  expect(result.records[desk.id].history[0].table).toBeUndefined()
})
it('reads Vietnamese CSV and rejects binary, empty and fake image files',async()=>{
  const read=(value:string,image=false)=>readSource(new File([value],image?'test.png':'test.csv',{type:'image/png'}),image,new AbortController().signal,()=>{})
  expect(await read('Mục,Giá')).toBe('Mục,Giá')
  await expect(read('')).rejects.toThrow()
  await expect(read('abc\0')).rejects.toThrow()
  await expect(read('fake',true)).rejects.toThrow()
})
