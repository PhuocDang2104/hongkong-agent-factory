import { afterEach, describe, expect, it, vi } from 'vitest'
import { count, type Session } from '../src/features/studio/factory'
import { block, wire, type Graph } from '../src/features/studio/pipeline'
import { probeGraph } from '../src/features/studio/assistant/pipProject'
import { registerCsv, registerLines, runRegister, type Register } from '../src/features/studio/manualRegister'
import { configure, desksFor, execute, executeCanvas, initialRecord, summarizeRecords } from '../src/features/studio/operations'

const id=(i:number)=>'12345678-abcd-4000-abcd-'+String(i).padStart(12,'0')
const rows=(values:string[])=>values.map((n,i)=>['R'+(i+1),n,'Sample',id(i)])
function register(threshold='5',filtered=false):Register {
  return {
    fields:[{name:'Batch',type:'text'},{name:'Depth',type:'number'},{name:'Owner',type:'text'}],
    rules:[{id:'Inspect',left:'Depth',op:'>=',right:threshold}],
    scope:filtered?'where':'all',predicate:filtered?'Inspect':'',
    outputs:['Batch','Depth','Owner','Inspect'],
  }
}

function setup(program=register()){
  const node=block('operation',0,0)
  node.data.register=program
  const graph:Graph={nodes:[node,block('output',230,0)],edges:[wire('operation','output')]}
  const session:Session={
    id:'specimen',kind:'agent',automatic:true,messages:[],versions:[{
      request:'Inspect samples by depth',started:1,checkpoints:Array(count).fill(1),
      spec:{title:'Sample log',fields:program.fields,layout:'Table',formula:'Sum',
        accent:'blue',search:true,csv:true,summary:true},
      factory:{id:'verified',phase:'TESTED',digest:'a'.repeat(64),graph},
    }],
  }
  const desk=desksFor([session])[0]
  const getItem=vi.fn((key:string)=>{expect(key).toBe('atomix.tool.specimen.1');return '[]'})
  vi.stubGlobal('localStorage',{getItem})
  return {desk,graph,state:initialRecord(desk),getItem}
}

afterEach(()=>vi.unstubAllGlobals())
describe('Manual register',()=>{
  it('distinguishes equal totals through Canvas and a fresh manual run with the same IDs',()=>{
    const {desk,graph,state,getItem}=setup()
    const a=rows(['4','5','7']),b=rows(['7','5','4'])
    probeGraph(graph)
    getItem.mockReturnValueOnce(JSON.stringify(a))
    const first=executeCanvas(desk,state,graph,1).receipt
    expect(first.sheet?.rows.map(r=>[r.Batch,r.Depth,r.Inspect])).toEqual([['R1',4,0],['R2',5,1],['R3',7,1]])
    getItem.mockReturnValueOnce(JSON.stringify(b))
    const second=execute([desk],{},desk.id,2)[desk.id].history[0]
    expect(second.sheet?.rows.map(r=>[r._rowId,r.Inspect])).toEqual([[id(0),1],[id(1),1],[id(2),0]])
    expect(getItem).toHaveBeenCalledTimes(2)
    expect(first.sheet?.rows[0].Depth).toBe(4)
    expect(summarizeRecords(desk,a.map(r=>r.slice(0,3))).lines)
      .toEqual(summarizeRecords(desk,b.map(r=>r.slice(0,3))).lines)
  })

  it('retains identical entries, separates missing values and never coerces blanks to zero',()=>{
    const a=rows(['0','','0','-1'])
    a[2][0]=a[0][0]
    const sheet=runRegister(register('0',true),registerLines(a.reverse()))
    expect(sheet.rows.map(r=>r._rowId)).toEqual([id(2),id(0)])
    expect(sheet.exceptions).toEqual([{row:{Batch:'R2',Depth:'',Owner:'Sample',_rowId:id(1)},missing:['Depth']}])
    expect(runRegister(register('1',true),registerLines(a)).rows).toEqual([])
    expect(runRegister(register('0'),[]).rows).toEqual([])
  })

  it('CSV uses the visible columns and protects formula-like text without changing negative numbers',()=>{
    const sheet=runRegister(register(),registerLines([['=SUM(1)','-7','Name, "two"',id(1)]]))
    expect(registerCsv(sheet)).toBe('\ufeff"Batch","Depth","Owner","Inspect"\r\n"\'=SUM(1)","-7","Name, ""two""","0"')
  })

  it('fails closed on bad cells, duplicate identity, changed rules, scheduling and outgoing handoffs',()=>{
    const {desk,graph,state}=setup()
    const [row]=rows(['4'])
    expect(()=>runRegister(register(),registerLines([row,row]))).toThrow(/row ID/)
    expect(()=>runRegister(register(),registerLines(rows(['not a number'])))).toThrow(/number/)
    expect(()=>runRegister(register(),registerLines([row.slice(0,-1)]))).toThrow(/version/)
    const changed=structuredClone(graph)
    changed.nodes[0].data.register=register('7')
    expect(executeCanvas(desk,state,changed,1).receipt.status).toBe('FAILED')
    for (const patch of [{frequency:'daily' as const},{next:'another'}])
      expect(()=>configure([desk],{},desk.id,0,{...state.settings,...patch},1)).toThrow(/manually/)
  })
})
