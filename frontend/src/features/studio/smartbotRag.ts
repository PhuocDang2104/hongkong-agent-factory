import type { Bank } from './bank'
import { clean } from './composer'

// Only the current desk's policy edition and the built-in OCR sample are searchable.
// Return the matching passage itself. Never include a question or raw record in a draft.
const normalize = (text: string) => clean(text).replace(/[^a-z0-9]+/g, ' ').trim()
const aliases: Record<string, string[]> = {
  'MS-01': ['báo giá', 'mua sắm', 'quotes', 'quotations'],
  'NCC-02': ['nhà cung cấp', 'supplier'],
  'DC-04': ['invoices', 'three-way matching'],
}

export function previewRag(questions: string[], policies: Bank['policies'] = []) {
  const sources = policies.map(p => ({
    id: p.code, citation: p.code + ' · v' + p.version, vi: p.rule, en: p.english,
    phrases: [p.title, p.en, ...p.terms.split(','), ...(aliases[p.code] ?? [])].map(normalize).filter(Boolean),
  }))
  sources.push({
    id: 'TF-1041', citation: 'TF-1041 · INV-72',
    vi: 'Hồ sơ đang chờ bổ sung chứng từ vận tải.',
    en: 'The case is awaiting the transport document.',
    phrases: ['tf 1041'],
  })
  return questions.map(question => {
    const words = ' ' + normalize(question) + ' '
    const vi = /[đĐ\p{M}]/u.test(question.normalize('NFD'))
      || /\b(ho so|quy dinh|bao gia|hoa don|can gi|nha cung cap|cho toi)\b/.test(words)
    const codes = clean(question).match(/\b[a-z]{2,5}-\d+\b/g)
    const matches = sources.filter(source => codes
      ? codes.includes(source.id.toLowerCase())
      : source.phrases.some(phrase => words.includes(' ' + phrase + ' ')))
    if (matches.length !== 1 || (codes && new Set(codes).size !== 1)) {
      return vi ? 'Chưa đủ căn cứ. Hãy cung cấp một mã tài liệu.' : 'Insufficient evidence. Specify one document ID.'
    }
    const source = matches[0]
    return '[' + source.citation + '] ' + (vi ? source.vi : source.en)
  })
}
