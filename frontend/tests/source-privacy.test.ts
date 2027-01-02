import { expect, it } from 'vitest'
import { maskLocal } from '../src/features/studio/supplier/privacy'
import { reviewedScan, UncertainScan } from '../src/features/studio/readSource'

it('redacts identity numbers locally without removing reference codes',()=>{
  const source='AR-001212 / AB123456A / INV123456(5) / HKID W800002(A) / xy 001234 ( a ) / 香港身分證號：T6543210'
  const safe='AR-001212 / AB123456A / INV123456(5) / HKID [masked] / [masked] / 香港身分證號：[masked]'
  expect(maskLocal(source)).toBe(safe)
  expect(maskLocal(safe)).toBe(safe)
  expect(maskLocal('QZ-654321（0） HKID No. aa123456a')).toBe('[masked] HKID No. [masked]')
})

it('masks compact identity fields across scripts and preserves adjacent business codes',()=>{
  const source=[
    'HKID (without separators): S2345678',
    'HK ID as printed on card: LX 987654 A',
    '香港身份證（不含括號）：T6543210',
    '   G123456A  ',
    'HKID: H9876543, contract AB123456A',
    'HKID unavailable',
    'Invoice: AC1234567 / AR-26001 / INV-26001',
  ].join('\n')
  const expected=[
    'HKID (without separators): [masked]',
    'HK ID as printed on card: [masked]',
    '香港身份證（不含括號）：[masked]',
    '   [masked]  ',
    'HKID: [masked], contract AB123456A',
    'HKID unavailable',
    'Invoice: AC1234567 / AR-26001 / INV-26001',
  ].join('\n')
  expect(maskLocal(source)).toBe(expected)
  expect(maskLocal(expected)).toBe(expected)
})

it('keeps record boundaries and Latin names while joining OCR segmentation in traditional Chinese',()=>{
  const text='供應 商 XY-518 : 香 港 科 技 有 限 公司\n到 期 日 : 2028 年 11 月 3 日 , River Works'
  expect(reviewedScan({text,confidence:92,blocks:null}))
    .toBe('供應商 XY-518 : 香港科技有限公司\n到期日 : 2028年11月3日 , River Works')
})

it('preserves blank edge cells and tabs between Han table columns',()=>{
  const text='\t甲\t乙\t\n\tA\tB\t'
  expect(reviewedScan({text,confidence:95,blocks:null})).toBe(text)
})

it('holds an uncertain scan before it can be submitted for extraction',()=>{
  expect(()=>reviewedScan({text:'unreadable',confidence:42,blocks:null})).toThrow(UncertainScan)
  expect(()=>reviewedScan({text:'ID �',confidence:90,blocks:null})).toThrow(UncertainScan)
  expect(()=>reviewedScan({text:'  ',confidence:0,blocks:null})).toThrow('ocr')
})
