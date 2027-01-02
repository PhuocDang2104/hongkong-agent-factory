import { describe, expect, it } from 'vitest'
import { contracts, describeAgent, invoices, previewRows } from '../src/features/studio/tour/exampleAgent'
import { chatInput, requestSheet, requests, splitRequest } from '../src/features/studio/tour/requests'

describe('Chat requests in Excel',()=>{
  it('uses the messages and quantities from the animations',()=>{
    const output=requestSheet(chatInput.split('\n').map(splitRequest))
    expect(output.columns).toEqual(['Item','Quantity'])
    expect(output.rows).toEqual(requests.map(({item,quantity})=>({Item:item,Quantity:quantity})))
  })
  it('reads edited messages and rejects incomplete requests',()=>{
    expect(requestSheet([splitRequest('7 laptops')]).rows).toEqual([{Item:'Laptop',Quantity:7}])
    expect(()=>splitRequest('laptops')).toThrow()
    expect(()=>splitRequest('0 mice')).toThrow()
  })
})

describe('Quick start with synthetic records', () => {
  it('keeps the two contracts for one supplier separate', () => {
    const rows = previewRows('contracts', contracts.map(item => item.cleared), [])
    expect(rows.map(row => [row.id,row.status,row.owner])).toEqual([
      ['AR-26001','Awaiting review','Risk'], ['AR-26009','Ready to sign','Procurement'],
    ])
  })
  it('recomputes both statuses without changing the samples', () => {
    expect(previewRows('contracts',[true,true],[]).filter(r=>r.needsReview)).toHaveLength(0)
    expect(previewRows('contracts',[false,false],[]).filter(r=>r.needsReview)).toHaveLength(2)
    expect(contracts.map(item=>item.cleared)).toEqual([false,true])
  })
  it('shows the direction of an invoice discrepancy and removes it after a correction', () => {
    const input = invoices.map(row => String(row.billed))
    const report = () => previewRows('invoices',[],input)
    expect(report().map(r=>r.detail)).toEqual(['0','+80,000'])
    input[1] = String(invoices[1].amount-100)
    expect(report()[1].detail).toBe('-100')
    input[1] = String(invoices[1].amount)
    expect(report().every(row=>!row.needsReview)).toBe(true)
  })
  it('describes the selected task and filter in the request', () => {
    expect(describeAgent({task:'invoices',exceptionsOnly:true})).toContain('Only show invoices')
    expect(describeAgent({task:'contracts',exceptionsOnly:false})).toContain('every contract')
  })
})
