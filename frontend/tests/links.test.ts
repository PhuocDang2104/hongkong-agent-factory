import { afterEach, describe, expect, it, vi } from 'vitest'
import { preparePipProject } from '../src/features/studio/assistant/queryProject'
import { maskLocal } from '../src/features/studio/supplier/privacy'

// The server returns a brief with whole links and checks that the same text comes back.
const word = 'https://contoso.sharepoint.com/:w:/r/sites/Finance/_layouts/15/Doc.aspx?sourcedoc=%7B12345678-90AB-4CDE-8F01-23456789ABCD%7D&file=Theo%20doi.docx'
const sheet = 'https://docs.google.com/spreadsheets/d/1TargetFile/edit#gid=1874509233'

afterEach(() => vi.unstubAllGlobals())

describe('links in a brief', () => {
  it('keeps the digits that pick a file or a sheet', () => {
    const brief = `Đọc ${word}, rồi điền ${sheet}.\nBước 1. Mở “${sheet}”.`
    expect(maskLocal(brief)).toBe(brief)
    const setItem = vi.fn()
    vi.stubGlobal('sessionStorage', { setItem, getItem: () => null, removeItem: () => {} })
    expect(preparePipProject('11111111-2222-4333-8444-555555555555', 'turn', brief).brief).toBe(brief)
    expect(JSON.parse(setItem.mock.calls[0][1]).brief).toBe(brief)
  })
  it('still masks numbers, addresses and secrets around and inside a link', () => {
    expect(maskLocal(`Gọi 0912 345 678 hoặc an@acb.example. ${sheet} 0912345678`))
      .toBe(`Gọi [••••] hoặc [email]. ${sheet} [••••]`)
    expect(maskLocal('https://a.example/x?token=abc123')).toBe('https://a.example/x?token=[••••]')
  })
})
