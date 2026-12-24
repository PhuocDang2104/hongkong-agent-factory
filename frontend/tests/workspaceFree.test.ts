import {describe,expect,it} from 'vitest'
import {calculate,pasteBlock} from '../src/features/studio/recorder/workspace/formula'
import {query} from '../src/features/studio/recorder/workspace/query'
import {independent,next,transition,fresh} from '../src/features/studio/recorder/workspace/model'
import {applyChange,blankWork,sampleSource} from '../src/features/studio/recorder/workspace/work'

describe('Independent workspace',()=>{
  it('evaluates cell references, ranges and precedence on a fresh snapshot',()=>{
    const cells={A1:'10',B1:'5',A2:'=A1+2*B1',A3:'=SUM(A1:A2)*10%',B2:'=AVERAGE($A$1:A2)',
      C1:'=ROUND(1/3,2)',C2:'=MAX(A1:B2)-MIN(A1:B2)',C3:'=COUNT(A1:B2)',C4:'=abs(-2)^3'}
    const read=calculate(cells)
    expect(['A2','A3','B2','C1','C2','C3','C4'].map(read)).toEqual([20,3,15,.33,15,4,8])
    expect(calculate({...cells,B1:'20'})('A3')).toBe(6)
  })
  it('supports rectangular paste and rejects overflow atomically',()=>{
    expect(pasteBlock('B3','abc\t5\r\n4\t=B4+C3\r\n')).toEqual({B3:'abc',C3:'5',B4:'4',C4:'=B4+C3'})
    expect(()=>pasteBlock('P100','x\ty')).toThrow()
  })
  it('shows errors for invalid entries, recursion and non-spreadsheet expressions',()=>{
    const read=calculate({A1:'=B1',B1:'=A1',C2:'=1/0',D3:'=Z3',E1:'=NOPE(1)',F1:'=1+',G1:'=A1;B1',H1:'text',I1:'=H1+1'})
    expect(['A1','B1','C2','D3','E1','F1','G1','I1'].map(read)).toEqual([
      '#CYCLE!','#CYCLE!','#DIV/0!','#REF!','#NAME?','#ERROR!','#CYCLE!','#VALUE!'])
  })
  const sql=(statement:string)=>query(statement,sampleSource.orders)
  it('projects, filters, orders and limits in memory',()=>{
    const result=sql("select code as po, amount from public.orders where code LIKE 'PO-0%' and amount >= 80000000 order by amount desc limit 2;")
    expect(result.rows).toEqual([{po:'PO-008',amount:240000000},{po:'PO-011',amount:200000000}])
    expect(sql("SELECT * FROM orders WHERE vendor = 'Lam Sơn'").rows.map(r=>r.code)).toEqual(['PO-001','PO-010','PO-011'])
    expect(sql('select * from orders limit 0').rows).toEqual([])
  })
  it('aggregates projected numeric data',()=>{
    expect(sql('SELECT count(*) AS n, sum(delta) AS diff, max(amount) AS peak FROM invoices WHERE delta > 0').rows)
      .toEqual([{n:1,diff:80000,peak:240000000}])
  })
  it.each(['UPDATE orders SET amount = 0','SELECT * FROM orders; SELECT * FROM orders',
    'SELECT missing FROM orders','SELECT * FROM elsewhere','SELECT * FROM orders LIMIT -1',
    'SELECT * FROM orders WHERE code = PO-001','SELECT code FROM orders -- hello'])('rejects %s',line=>{
      expect(()=>sql(line)).toThrow()
  })
  it('accepts free edits before any step and never enters tutorial or verification',()=>{
    const s=independent()
    const edited=transition(s,{kind:'work',change:{type:'cells',sheet:'blank',values:{A1:'=2+3'}},tab:'main'})
    expect(next(edited)).toBeUndefined()
    expect(edited.work.blank.A1).toBe('=2+3')
    expect(transition(edited,{kind:'do',op:'save',actor:'user',tab:'main'})).toBe(edited)
    expect(edited.entries).toEqual([])
  })
  it('stores manual changes independently from invoice validation',()=>{
    const edited=transition(fresh(sampleSource),{kind:'work',change:{type:'cells',sheet:'ledger',values:{A2:'Other',C2:'-8'}},tab:'sheets'})
    expect(edited.work.ledger).toEqual({A2:'Other',C2:'-8'})
    expect(edited.steps).toEqual([])
    expect(edited.control).toBe('manual')
  })
  it('preserves independent chat threads and ignores repeated sends',()=>{
    const event={type:'message' as const,message:{thread:'HD-008',id:'one',at:3,text:'Sample'}}
    const chat=applyChange(blankWork(),event)
    expect(applyChange(chat,event).sent).toEqual([event.message])
  })
})
