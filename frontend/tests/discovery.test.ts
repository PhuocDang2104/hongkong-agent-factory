import { describe, expect, it } from 'vitest'
import { confirmBuild, directCommand, disconnected, policyAction } from '../src/features/studio/discovery'
import type { Bank } from '../src/features/studio/bank'
import type { Intake } from '../src/features/studio/policyBrief'

describe('New Agent conversation',()=>{
  it.each([
    'Who are you?', 'What if we build an expense tracker?', 'Tôi muốn thảo luận về hợp đồng',
    'Build an expense tracker? Explain it first.', 'Tạo agent kiểm tra P1 nhưng chưa làm nhé',
    'Tạo agent tổng hợp chính sách ACB', 'What skills can I combine with OCR?',
    'Chưa tạo gì cả, hỏi bên Solution xem có nguồn nào', 'Write a haiku about an ATM',
  ])('leaves the conversation to the model for %s', text=>{
    expect(directCommand(text,true)).toBe(false)
    expect(confirmBuild(text)).toBe(false)
  })
  it.each(['Build an expense tracker','Create an agent to review P1 incidents',
    'Tạo agent dự báo tiếp quỹ ATM','Tạo agent tìm lỗi tái diễn qua các kỳ kiểm tra',
    'Tạo agent kiểm tra RTO và RPO','Tạo agent đối soát lô giao dịch'])('keeps explicit commands for %s', text=>{
    expect(directCommand(text,false)).toBe(true)
  })
  it('keeps policy selection open across digressions without inferring approval',()=>{
    const bank={policies:[]} as unknown as Bank
    const prior:Intake={request:'brief',lang:'en',kind:'policy',codes:['MS-01'],depth:'brief'}
    expect(policyAction('Why this code?',bank,prior)).toBe(false)
    expect(disconnected('Why this code?',bank,false,prior).intake).toEqual(prior)
    expect(policyAction('Confirm build',bank,prior)).toBe(true)
    expect(confirmBuild('yes')).toBe(false)
    expect(confirmBuild('Xác nhận tạo agent')).toBe(true)
  })
})
