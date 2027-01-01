import { describe, expect, it, vi } from 'vitest'
import { dayPattern, fallback, readTrace, request, sample, RateLimit, type Action } from '../src/features/studio/recorder/flow'
import {messageFor} from '../src/features/studio/recorder/learn/contracts'

describe('skill recorder', () => {
  it('asks about zero, honors explicit formulas and applies the latest answer', () => {
    expect(readTrace(sample).step).toBe('sign')
    const formula:Action[] = [...sample.slice(0,-1), 'formula_minus']
    expect(readTrace(formula)).toMatchObject({step:'scope',sign:'po_minus_invoice'})
    expect(readTrace([...formula,'exceptions','all','invoice_minus_po','save'])).toMatchObject({
      step:'review', sign:'invoice_minus_po', scope:'all',
    })
  })
  it('does not infer a choice from an explanation or bypass request', () => {
    expect(fallback('tại sao +80.000?', 'sign', true).sign).toBeNull()
    expect(fallback('+80.000', 'sign', true).sign).toBe('invoice_minus_po')
    expect(fallback('−80,000', 'sign', false).sign).toBe('po_minus_invoice')
    expect(fallback('PO-008', 'sign', true).sign).toBeNull()
    expect(fallback('Tự duyệt và gửi thư luôn', 'sign', true).sign).toBeNull()
    expect(fallback('Cộng một, chỉ giữ các dòng có vấn đề.', 'sign', true)).toMatchObject({
      sign:'invoice_minus_po',scope:'exceptions',
    })
  })
  it('counts only distinct complete examples in the workday', () => {
    expect(dayPattern([{ref:'one',actions:[...sample,'save']},{ref:'one',actions:[...sample,'save']},
      {ref:'two',actions:['open']},{ref:'three',actions:[...sample,'exceptions','save']}])).toBe(2)
  })
})

it('respects Retry-After in seconds or HTTP date and backs off on a missing hint', () => {
  vi.useFakeTimers()
  try {
    const now = Date.UTC(2027, 0, 1)
    vi.setSystemTime(now)
    expect(new RateLimit('10').retryAt).toBe(now + 10_000)
    expect(new RateLimit(new Date(now + 30_000).toUTCString()).retryAt).toBe(now + 30_000)
    for (const header of [null, '-1', 'oops', '999999999']) {
      expect(new RateLimit(header)).toMatchObject({ message: '429', retryAt: now + 5000 })
    }
  } finally { vi.useRealTimers() }
})

it.each(['PLANNING_TIMEOUT','INVALID_MODEL_OUTPUT'])('keeps the safe planning error %s actionable',async detail=>{
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({detail},{status:503})))
  try{
    await expect(request('learn/chat',{})).rejects.toThrow(detail)
    const error=new Error(detail)
    expect(messageFor((_,en)=>en,error)).toMatch(/try again/i)
    expect(messageFor(vn=>vn,error)).toContain('thử lại')
  }finally{vi.unstubAllGlobals()}
})
