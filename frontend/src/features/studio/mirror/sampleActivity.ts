import { canAutomate, sampleReport, type Analysis, type Suggestion } from './analysis'
import { field } from './labels'

// Fictional locations for the sample dashboard only. The extension has no document
// names, sheet names or cell addresses, and the analysis API never receives them.
export function sampleActivity(ref: string, vi: boolean) {
  const t = (vn: string, en: string) => vi ? vn : en
  const chat = t('nhóm Zalo “Mua sắm IT”', 'the “IT Procurement” Zalo group')
  const requests = t('sheet “Yêu cầu” trong', 'the “Requests” sheet in') + ' Tien_do_mua_sam.xlsx'
  const invoices = t('sheet “Đầu vào” trong', 'the “Incoming” sheet in') + ' Hoa_don_thang_12.xlsx'
  const payments = t('sheet “Chờ duyệt” trong', 'the “Pending” sheet in') + ' Theo_doi_thanh_toan.xlsx'
  switch (ref) {
    case 'P1': return { from: chat, to: requests, mapping: [
      field('status', vi) + ' → F', field('owner', vi) + ' → G',
    ] }
    case 'P2': return { from: invoices, to: payments, mapping: [
      'B (' + field('vendor', vi) + ') → C', 'D (' + field('amount', vi) + ') → D',
      'F (' + field('due', vi) + ') → E',
    ] }
    case 'S1': return { from: chat, to: requests }
  }
}

function samplePrompt(ref: string, vi: boolean) {
  const path = sampleActivity(ref, vi)
  if (!path?.mapping) return ''
  if (ref === 'P1') return vi
    ? `Theo dõi tin nhắn mới trong ${path.from}. Khi có cập nhật về một yêu cầu mua sắm, hãy tự tìm đúng dòng trong ${path.to} và lưu tiến độ vào cột F, tên người phụ trách vào cột G. Giữ nguyên thông tin không được nhắc đến. Chỉ hỏi tôi nếu không xác định được đúng yêu cầu.`
    : `Monitor new messages in ${path.from}. When someone shares a procurement update, find the matching row in ${path.to} and automatically save the status in column F and the person responsible in column G. Leave unmentioned fields unchanged. Only ask me if you can’t identify the request.`
  return vi
    ? `Mỗi khi có hóa đơn mới trong ${path.from}, hãy tự thêm một dòng vào ${path.to}. Kiểm tra mã hóa đơn để tránh nhập trùng. Lấy tên nhà cung cấp từ cột B sang cột C, giữ số tiền ở cột D và chuyển hạn trả từ cột F sang cột E. Tự lưu các dòng đầy đủ và chỉ báo tôi khi thiếu thông tin.`
    : `Watch ${path.from} for new invoices. For each one, automatically add a row to ${path.to}. Check the invoice number first to skip duplicates. Copy the supplier from column B into C, keep the amount in D and move the due date from F to E. Save complete rows automatically and only flag missing details.`
}

export function withSampleContext(analysis: Analysis, vi: boolean): Analysis {
  return { ...analysis, suggestions: analysis.suggestions.map(item => {
    if (!canAutomate(item) || item.action !== 'extract') return item
    return { ...item, prompt: samplePrompt(item.evidence[0], vi) || item.prompt }
  }) }
}

// Local demo turns never read the extension, mark anything as reviewed or call a model.
export function sampleReview(vi: boolean) {
  const t = (vn: string, en: string) => vi ? vn : en
  const suggestions: Suggestion[] = [
    {
      evidence: ['P1'], decision: 'create', action: 'extract', prompt: samplePrompt('P1', vi),
      title: t('Cập nhật Excel từ tin nhắn Zalo', 'Update Excel from Zalo messages'),
      reason: t('“Máy in để Lan phụ trách nhé. Vẫn đang chờ báo giá.”',
        '“Lan’s handling the printer order. We’re still waiting for a quote.”'),
      human: t('Mình sẽ tìm dòng “Máy in”, ghi “Đang chờ báo giá” vào cột F và “Lan” vào cột G. Nếu có hai yêu cầu mua máy in mà mình chưa rõ tin nhắn nói đến cái nào, mình mới hỏi lại bạn.',
        'I’ll find the printer request and put “Waiting for a quote” in column F and “Lan” in G. I’ll only ask you if there’s more than one printer request and I can’t tell which one they mean.'),
    },
    {
      evidence: ['P2'], decision: 'create', action: 'extract', prompt: samplePrompt('P2', vi),
      title: t('Thêm hóa đơn mới vào bảng thanh toán', 'Add new invoices to the payment sheet'),
      reason: t('Ví dụ, hóa đơn của An Phát ghi 2.500.000 đồng, hạn trả ngày 28/12.',
        'Say an invoice from An Phát shows 2,500,000 VND due on 28 December.'),
      human: t('Mình sẽ kiểm tra mã hóa đơn trước. Nếu chưa có trong bảng thanh toán, mình sẽ thêm một dòng, điền “An Phát” vào cột C, 2.500.000 đồng vào cột D và 28/12 vào cột E rồi lưu luôn.',
        'I’ll check the invoice number first. If it’s new, I’ll add and save a row with An Phát in column C, 2,500,000 VND in D and 28 December in E.'),
    },
  ]
  return { report: sampleReport, analysis: { source: 'rules', model: null, suggestions } satisfies Analysis }
}
