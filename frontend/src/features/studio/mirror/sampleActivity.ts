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

export type SampleMode = 'register' | 'text'

// Keep the example, message and editable request on the same Factory-checked path.
function sampleTask(ref: string, vi: boolean, mode: SampleMode) {
  const path = sampleActivity(ref, vi)
  if (!path?.mapping) return
  const t = (vn: string, en: string) => vi ? vn : en
  const chat = ref === 'P1'
  const fields = chat ? t('Món hàng, Tiến độ, Người phụ trách', 'Item, Status, Owner')
    : t('Mã hóa đơn, Nhà cung cấp, Số tiền, Hạn trả', 'Invoice number, Supplier, Amount, Due date')
  const title = chat ? t('Tiến độ mua sắm từ tin nhắn Zalo', 'Procurement updates from Zalo messages')
    : t('Chuẩn bị bảng thanh toán hóa đơn', 'Prepare invoice rows for payment')
  const reason = chat
    ? t('“Máy in để Lan phụ trách nhé. Vẫn đang chờ báo giá.”', '“Lan is handling the printer order. Still waiting for a quote.”')
    : t('Hóa đơn HĐ-102 của An Phát ghi 2.500.000 đồng, hạn trả 28/12.',
        'Invoice HD-102 from An Phát is for 2,500,000 VND, due on 28/12.')
  const human = chat
    ? t('Sau khi kiểm tra dòng Máy in, bạn chép “Đang chờ báo giá” vào cột F và “Lan” vào cột G của Excel.',
        'Review the printer row, then copy “Waiting for a quote” to column F and “Lan” to column G in Excel.')
    : t('Bạn kiểm tra mã hóa đơn và tự chuyển nhà cung cấp, số tiền, hạn trả vào cột C, D, E của Excel.',
        'Check the invoice number and copy the supplier, amount and due date to columns C, D and E in Excel.')
  const offer = mode === 'text'
    ? t(`Bạn dán ${chat ? 'tin nhắn' : 'nội dung hóa đơn'} mẫu và kiểm tra. Agent tách các cột ${fields} thành bảng để bạn chép sang Excel.`,
        `Paste and review sample ${chat ? 'messages' : 'invoice text'}. The agent extracts ${fields} into a table for you to copy into Excel.`)
    : t(`Mình có thể tạo sổ để bạn nhập tay các cột ${fields}. Bạn có thể tìm lại từng dòng hoặc xuất CSV để mở trong Excel.`,
        `I can create a register where you manually enter ${fields}. Search the rows or export a CSV to open in Excel.`)
  const goal = chat ? t('tiến độ mua sắm', 'procurement updates') : t('thanh toán hóa đơn', 'invoice payments')
  const prompt = mode === 'text'
    ? t(`Tạo agent lập bảng ${goal} trong Studio khi tôi bấm Chạy. Tôi tự dán và kiểm tra văn bản mẫu từ ${path.from}. Trích nguyên văn các cột ${fields}. Mỗi ${chat ? 'tin' : 'hóa đơn'} một dòng, thiếu giá trị thì để trống. Hiện bảng đề xuất kèm tóm tắt và dẫn chứng trong Studio. Tôi tự đối chiếu và chép sang ${path.to}.`,
        `Create an agent to prepare a table of ${goal} in Studio on manual run. I paste and review sample text from ${path.from}. Extract these fields verbatim: ${fields}. One row per ${chat ? 'message' : 'invoice'}. Leave missing cells blank. Display the table, summary and source excerpts in Studio. I check and copy the rows to ${path.to} myself.`)
    : t(`Tạo sổ ${goal} trong Studio. Tôi tự đọc ${path.from} rồi nhập tay từng trường vào các cột ${fields}. Dùng văn bản tự do để giữ nguyên cách viết. Cho tôi tìm kiếm, bấm Chạy để đếm dòng và dùng nút xuất CSV riêng. Tôi tự cập nhật ${path.to} ngoài Studio.`,
        `Create a Studio register for ${goal}. I read ${path.from} and manually enter each field as free text to preserve the original wording: ${fields}. Enable search, a manual Run to count rows and a separate CSV export button. I update ${path.to} myself outside Studio.`)
  return { title, reason, human, offer, prompt }
}

export function withSampleContext(analysis: Analysis, vi: boolean, mode: SampleMode): Analysis {
  return { ...analysis, suggestions: analysis.suggestions.map(item => {
    if (!canAutomate(item) || item.action !== 'extract') return item
    const task = sampleTask(item.evidence[0], vi, mode)
    return task ? { ...item, ...task } : item
  }) }
}

export function sampleReview(vi: boolean, mode: SampleMode) {
  const suggestions: Suggestion[] = ['P1', 'P2'].map(ref => ({
    evidence: [ref], decision: 'create', action: 'extract', ...sampleTask(ref, vi, mode)!,
  }))
  return { report: sampleReport, analysis: { source: 'rules', model: null, suggestions } satisfies Analysis }
}
