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

// Preserve the business request independently of the current account, inputs or browser.
// Factory checks the exact draft, and Pip asks before changing its scope.
function samplePrompt(ref: string, vi: boolean) {
  const path = sampleActivity(ref, vi)
  if (!path?.mapping) return ''
  if (ref === 'P1') return vi ? `Tạo agent “Cập nhật tiến độ mua sắm”.

VIỆC TÔI ĐANG LÀM TAY
Tôi đọc tin nhắn trong ${path.from} rồi chép tiến độ sang ${path.to}, 9 lần trong một ca.

NGUỒN VÀ NƠI NHẬN
- Nguồn: ${path.from}, https://zalo.example/nhom/mua-sam-it
- Nơi nhận: ${path.to}, https://excel.example/Tien_do_mua_sam.xlsx

CÁC BƯỚC AGENT CẦN LÀM
Bước 1. Theo dõi tin nhắn mới trong nhóm. Bỏ qua tin không nói về yêu cầu mua sắm nào.
Bước 2. Lấy ra tên món hàng, tiến độ và tên người phụ trách từ mỗi tin.
Bước 3. Tìm đúng dòng của yêu cầu theo tên món hàng.
Bước 4. Ghi tiến độ vào cột F và tên người phụ trách vào cột G.
Bước 5. Giữ nguyên những ô mà tin nhắn không nhắc đến.
Bước 6. Tự lưu file, rồi ghi lại dòng đã đổi kèm tin nhắn gốc để tôi tra lại.

KẾT QUẢ CẦN CÓ
Mỗi yêu cầu có tiến độ và người phụ trách mới nhất. Cuối ca có danh sách các dòng đã đổi.

KHI CÓ VẤN ĐỀ
- Có nhiều yêu cầu trùng tên món hàng thì hỏi tôi, không tự chọn.
- Tin thiếu tiến độ hoặc người phụ trách thì chỉ cập nhật phần có.
- Không mở được file thì báo tôi và giữ tin đó lại để làm sau.

VÍ DỤ
“Máy in để Lan phụ trách nhé. Vẫn đang chờ báo giá.” Ở dòng Máy in, cột F ghi “Đang chờ báo giá”, cột G ghi “Lan”.`
    : `Build an agent called “Procurement progress”.

WHAT I DO BY HAND
I read messages in ${path.from} and copy the progress into ${path.to}, 9 times in one session.

SOURCE AND DESTINATION
- Source: ${path.from}, https://zalo.example/groups/it-procurement
- Destination: ${path.to}, https://excel.example/Tien_do_mua_sam.xlsx

WHAT THE AGENT SHOULD DO
Step 1. Monitor new messages in the group. Skip any that are not about a procurement request.
Step 2. Take the item, its status and the person responsible from each message.
Step 3. Find the matching request by item name.
Step 4. Write the status in column F and the person responsible in column G.
Step 5. Leave cells alone when the message does not mention them.
Step 6. Save the file automatically, then log each changed row with the original message so I can look it up.

EXPECTED RESULT
Every request shows its latest status and owner. At the end of the day there is a list of changed rows.

WHEN SOMETHING IS OFF
- If several requests share the same item name, ask me instead of choosing one.
- If a message lacks the status or the owner, update only what it gives.
- If the file cannot be opened, tell me and keep the message for later.

EXAMPLE
“Lan’s handling the printer order. We’re still waiting for a quote.” On the printer row, column F becomes “Waiting for a quote” and column G becomes “Lan”.`
  return vi ? `Tạo agent “Nhập hóa đơn vào bảng thanh toán”.

VIỆC TÔI ĐANG LÀM TAY
Tôi chép từng hóa đơn từ ${path.from} sang ${path.to}, 5 lần trong một ca.

NGUỒN VÀ NƠI NHẬN
- Nguồn: ${path.from}, https://excel.example/Hoa_don_thang_12.xlsx
- Nơi nhận: ${path.to}, https://excel.example/Theo_doi_thanh_toan.xlsx

CÁC BƯỚC AGENT CẦN LÀM
Bước 1. Theo dõi hóa đơn mới ở nguồn.
Bước 2. Tìm mã hóa đơn trong bảng thanh toán để tránh nhập trùng. Đã có thì bỏ qua.
Bước 3. Thêm một dòng mới, chuyển tên nhà cung cấp từ cột B sang cột C.
Bước 4. Giữ số tiền ở cột D, không làm tròn hay đổi đơn vị.
Bước 5. Chuyển hạn trả từ cột F sang cột E, giữ dạng ngày/tháng.
Bước 6. Tự lưu các dòng đủ thông tin, rồi ghi lại mã hóa đơn vừa thêm.

KẾT QUẢ CẦN CÓ
Mỗi hóa đơn có đúng một dòng gồm nhà cung cấp, số tiền và hạn trả. Cuối ca báo số dòng đã thêm và số hóa đơn trùng.

KHI CÓ VẤN ĐỀ
- Thiếu mã hóa đơn, số tiền hoặc hạn trả thì chưa thêm, báo tôi phần còn thiếu.
- Trùng mã nhưng khác số tiền thì hỏi tôi, không ghi đè.
- Không mở được file thì báo tôi và giữ hóa đơn đó lại để làm sau.

VÍ DỤ
Hóa đơn của An Phát ghi 2.500.000 đồng, hạn trả 28/12. Dòng mới có “An Phát” ở cột C, 2.500.000 đồng ở cột D và 28/12 ở cột E.`
    : `Build an agent called “Invoices to payment sheet”.

WHAT I DO BY HAND
I copy each invoice from ${path.from} to ${path.to}, 5 times in one session.

SOURCE AND DESTINATION
- Source: ${path.from}, https://excel.example/Hoa_don_thang_12.xlsx
- Destination: ${path.to}, https://excel.example/Theo_doi_thanh_toan.xlsx

WHAT THE AGENT SHOULD DO
Step 1. Watch the source for new invoices.
Step 2. Look up the invoice number in the payment sheet to skip duplicates.
Step 3. Add a new row and copy the supplier from column B into column C.
Step 4. Keep the amount in column D. Do not round it or change the currency.
Step 5. Move the due date from column F to column E in day/month form.
Step 6. Save complete rows automatically, then log the invoice numbers that were added.

EXPECTED RESULT
Each invoice has exactly one row with its supplier, amount and due date. At the end of the day, report the rows added and the duplicates skipped.

WHEN SOMETHING IS OFF
- If the invoice number, amount or due date is missing, do not add the row. Tell me what is missing.
- If the number already exists with a different amount, ask me and do not overwrite it.
- If the file cannot be opened, tell me and keep the invoice for later.

EXAMPLE
An invoice from An Phát shows 2,500,000 VND due on 28/12. The new row has “An Phát” in column C, 2,500,000 VND in D and 28/12 in E.`
}

function sampleTask(ref: string, vi: boolean) {
  const prompt = samplePrompt(ref, vi)
  if (!prompt) return
  const t = (vn: string, en: string) => vi ? vn : en
  if (ref === 'P1') return {
    prompt,
    title: t('Cập nhật tiến độ mua sắm', 'Procurement progress'),
    reason: t('“Máy in để Lan phụ trách nhé. Vẫn đang chờ báo giá.”',
      '“Lan’s handling the printer order. We’re still waiting for a quote.”'),
    human: t('Ở dòng Máy in, ghi “Đang chờ báo giá” vào cột F và “Lan” vào cột G. Nếu trùng tên món hàng thì hỏi lại.',
      'On the printer row, put “Waiting for a quote” in F and “Lan” in G. Ask if more than one item matches.'),
    offer: t('Yêu cầu mẫu là theo dõi tin nhắn mới, cập nhật đúng dòng trong Excel và lưu lại các thay đổi.',
      'The sample asks for new messages to be monitored, the matching Excel row updated and the changes logged.'),
  }
  return {
    prompt,
    title: t('Nhập hóa đơn vào bảng thanh toán', 'Invoices to payment sheet'),
    reason: t('Hóa đơn của An Phát ghi 2.500.000 đồng, hạn trả 28/12.',
      'An invoice from An Phát shows 2,500,000 VND due on 28/12.'),
    human: t('Ở dòng mới, cột C ghi “An Phát”, cột D ghi 2.500.000 đồng và cột E ghi 28/12. Nếu trùng mã nhưng khác số tiền thì hỏi lại.',
      'The new row has An Phát in C, 2,500,000 VND in D and 28/12 in E. Ask if the same invoice number has a different amount.'),
    offer: t('Yêu cầu mẫu là theo dõi hóa đơn mới, kiểm tra trùng mã và lưu các dòng đủ thông tin vào bảng thanh toán.',
      'The sample asks for new invoices to be monitored, checked for duplicates and saved to the payment sheet when complete.'),
  }
}

export function withSampleContext(analysis: Analysis, vi: boolean): Analysis {
  return { ...analysis, suggestions: analysis.suggestions.map(item => {
    if (!canAutomate(item) || item.action !== 'extract') return item
    const task = sampleTask(item.evidence[0], vi)
    return task ? { ...item, ...task, open: undefined } : item
  }) }
}

// A separate, manual task based on the chat-to-sheet switches in the example.
// Its full message and scope are checked before display. Never rewrite the two
// original monitoring requests or add sample text to a real Mirror session.
function oneRunExample(vi: boolean): Suggestion {
  const t = (vn: string, en: string) => vi ? vn : en
  return {
    evidence: ['S1'], decision: 'create', action: 'extract',
    title: t('Bảng mua sắm · Chạy một lượt', 'Procurement table · One run'),
    reason: t('Máy in — Đang chờ báo giá — Lan', 'Printer — Awaiting quote — Lan'),
    offer: t('Từ một tin nhắn mẫu, tạo bảng gồm mặt hàng, trạng thái và người phụ trách. Không cần cài tiện ích.',
      'Turn one sample message into a table with the item, status and owner. No extension is required.'),
    human: t('Bạn duyệt bảng trong Studio và tự cập nhật bảng tính gốc.',
      'Review the table in Studio. You update the original spreadsheet yourself.'),
    prompt: vi ? `Tạo agent chạy thủ công từng lượt. Tôi dán và kiểm tra một tin nhắn mua sắm mẫu. Trích nguyên văn các cột Mặt hàng, Trạng thái và Người phụ trách. Bỏ trống ô thiếu thông tin. Hiện tóm tắt và dẫn chứng trong Studio. Tôi xem và duyệt bảng trước khi nhận kết quả. Tôi tự cập nhật bảng tính gốc.

Tin nhắn mẫu
Máy in — Đang chờ báo giá — Lan` : `Create a manual agent for one run at a time. I paste and review a sample procurement message. Extract the exact Item, Status and Owner into a table. Leave missing cells empty. Show a summary and source evidence in Studio. I review the table before approving the result. I update the original spreadsheet myself.

Sample message
Printer — Awaiting quote — Lan`,
  }
}

export function sampleReview(vi: boolean, inputReports = false) {
  const suggestions: Suggestion[] = ['P1', 'P2'].map(ref => ({
    evidence: [ref], decision: 'create', action: 'extract', ...sampleTask(ref, vi)!,
  }))
  if (inputReports) suggestions.unshift(oneRunExample(vi))
  return { report: sampleReport, analysis: { source: 'rules', model: null, suggestions } satisfies Analysis }
}
