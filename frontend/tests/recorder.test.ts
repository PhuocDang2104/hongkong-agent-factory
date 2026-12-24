import { describe, expect, it } from 'vitest'
import { dayPattern, fallback, readTrace, sample, type Action } from '../src/features/studio/recorder/flow'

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
