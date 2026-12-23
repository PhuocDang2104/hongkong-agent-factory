import type {Localize} from '../learn/contracts'
import {another,delta,formula,money,next,signed,type Command,type State} from './model'

export function label(op:Command,t:Localize){
  return {
    messages:'Messages',database:'Database',sheets:'Sheets',
    read:t('Đọc hóa đơn','Read invoice'),search:t('Dán mã PO','Paste PO number'),
    lookup:t('Tra cứu','Find order'),price:t('Lấy giá trị PO','Copy order total'),
    invoice:t('Số hóa đơn','Invoice ID'),po:t('Mã PO','PO number'),billed:t('Tiền hóa đơn','Invoice total'),
    amount:t('Giá trị PO','Order total'),forward:t('Hóa đơn − PO','Invoice − PO'),reverse:t('PO − Hóa đơn','PO − invoice'),
    save:t('Ghi vào bảng','Save row'),another:t('Giao cho PA','Let PA take over')
  }[op]
}
export function cue(s:State,t:Localize){
  const {code,billed,invoice}=s.message
  const trial=s.round==='replay'||s.round==='challenge'
  const step=next(s)
  const text=(title:string,body:string,ms=3300)=>({title,body,ms})
  if(s.issue){
    const descriptions={
      unknown:t(`Không có ${code} trong Database. Mình dừng ở đây để bạn kiểm tra, không tự đoán số tiền.`,
        `Database has no ${code}. I stopped without inventing an amount.`),
      duplicate:t(`${invoice} đã có trong Sheets. Mình giữ nguyên dòng trước để tránh ghi trùng.`,
        `${invoice} is already in Sheets. I kept the existing row to prevent a duplicate.`),
      stale:t('Nguồn dữ liệu đã thay đổi. Tải lại trang để lấy phiên bản mới.','Source data changed. Reload to get the new version.'),
      network:t('Chưa kiểm tra được kết quả. Bạn có thể thử lại mà không ghi trùng.','Could not verify the result. Retry without duplicating the row.'),
      mismatch:t('Kết quả chưa khớp với dữ liệu gốc nên mình chưa ghi dòng này.','The result did not match the source. No row was saved.'),
      wrong:t('Giá trị chưa khớp với nguồn. Dùng nút dán ở ô đang chọn để lấy đúng dữ liệu.','This does not match the source. Use the paste control to copy the original value.'),
      earlier:t('Chọn bước đang được đánh dấu trước nhé.','Complete the highlighted step first.'),
      formula:t(`Thử nhập ${formula(s,'forward')} hoặc ${formula(s,'reverse')}.`,`Try ${formula(s,'forward')} or ${formula(s,'reverse')}.`),
      edited:t('Mình đã giữ nội dung bạn nhập. Để tiếp tục bài mẫu, hãy sửa ô đang chọn hoặc dùng nút dán của ô đó.',
        'Your edit is saved. To continue the walkthrough, edit the selected cell or use its paste button.'),
      limit:t('Bảng mẫu đã đủ 40 dòng. Hãy bắt đầu lại.','This practice sheet holds 40 rows. Start again.')
    }
    return text(t('Cần bạn kiểm tra','Needs your attention'),descriptions[s.issue])
  }
  if(s.status==='checking')return text(t('Đối chiếu lần cuối','Checking the result'),
    t('Mình đọc lại đơn mua và chạy phép tính độc lập trước khi ghi vào bảng.',
      'I’ll check the original order and calculate the difference independently before saving.'))
  if(step==='another')return text(t('Đến lượt trợ lý','Your assistant takes over'),
    t(`Mình đã ghi được ${s.recipe.length} bước. Giờ mình sẽ áp dụng chúng cho ${another(s)?.invoice}, với mã PO và số tiền khác.`,
      `I recorded ${s.recipe.length} steps. I’ll try them on ${another(s)?.invoice}, which has a different order and amount.`),5400)
  if(!step){
    const d=delta(s)??0
    return text(d?t('Đã phát hiện chênh lệch','Difference found'):t('Số tiền trùng khớp','Amounts match'),
      t(`${invoice} đã được ghi vào dòng ${s.line}. ${d?'Chênh lệch là '+signed(d)+' đồng.':'Hai số tiền bằng nhau.'} Thử thay dữ liệu để kiểm tra lại nhé.`,
        `${invoice} is in row ${s.line}. ${d?'The difference is '+signed(d)+' VND.':'The amounts match.'} Try your own figures next.`))
  }
  const title=label(step,t)
  switch(step){
    case 'read':return s.control==='manual'?text(t('Mở tin nhắn hóa đơn','Read the invoice message'),
      t('Bạn lấy mã hóa đơn, mã PO và số tiền từ tin nhắn. Mình sẽ ghi lại các bước bạn thực hiện.',
        'Copy the invoice ID, PO number and amount from the message. I’ll record your steps.')):text(t(trial?'Đọc tin nhắn mới':'Đối soát từ tin nhắn',trial?'Read a new message':'From a message to a verified row'),
      trial?t(`Mình đọc ${invoice} và lấy mã ${code} ngay từ tin mới. Các giá trị ở lần trước sẽ không được dùng lại.`,
        `I’ll read ${invoice} and pick up ${code} from this message. The old values won’t carry over.`):
        t('Bạn cứ xem nhé. Mình sẽ làm mẫu cách kiểm tra một hóa đơn, rồi dùng những gì vừa học cho hóa đơn tiếp theo.',
          'Just watch. I’ll demonstrate how to check an invoice, then use those steps on a new one.'),5900)
    case 'database':return text(t('Đối chiếu với đơn mua','Check the purchase order'),
      t('Tin nhắn cho biết số tiền được yêu cầu. Mở Database để lấy số tiền đã đặt.','The message tells us what was billed. Database has the original order total.'))
    case 'messages':return text(title,t('Quay lại nguồn để lấy dữ liệu hóa đơn.','Go back to the original message.'))
    case 'search':return text(title,t(`Mình dùng ${code} làm khóa tra cứu. Mã này đi theo hóa đơn đang mở.`,
      `I’ll look up ${code}. The search key comes from the active invoice.`))
    case 'lookup':return text(title,t('Tìm đúng đơn theo mã, kể cả khi vị trí các dòng thay đổi.','Match the order by its code, even when the rows move.'),2750)
    case 'price':return text(title,t('Mình lấy số tiền của dòng vừa khớp làm mốc so sánh.','I’ll use the matched order amount as the reference.'),2850)
    case 'sheets':return text(t('Điền bảng đối soát','Fill the reconciliation sheet'),
      t('Mỗi hóa đơn chiếm một dòng riêng. Bạn có thể tiếp quản để tự điền hoặc đổi công thức.','Each invoice gets its own row. Take control to enter fields or change the formula.'),3750)
    case 'invoice':return text(title,t(`Điền ${invoice} để kiểm tra trùng khi ghi sổ.`,`Enter ${invoice} to catch duplicate invoices.`),2100)
    case 'po':return text(title,t(`Ghi ${code} để tra lại đơn mua khi cần.`,`Keep ${code} so we can trace this row back to its order.`),2100)
    case 'billed':return text(title,t(`Cột C lấy ${money(billed)} đồng từ tin nhắn.`,`Column C gets ${money(billed)} VND from the message.`),2250)
    case 'amount':return text(title,t('Cột D lấy giá trị từ Database.','Column D gets the value from Database.'),2100)
    case 'forward':case 'reverse':return text(t('Tính chênh lệch','Calculate the difference'),t(
      step==='forward'?'Lấy tiền hóa đơn trừ giá trị PO. Số dương nghĩa là hóa đơn cao hơn.':'Lấy giá trị PO trừ tiền hóa đơn. Số dương nghĩa là PO cao hơn.',
      step==='forward'?'Subtract the order amount from the invoice. A positive value means a higher invoice.':'Subtract the invoice from the order. Positive means the order was higher.'),3800)
    case 'save':return text(title,delta(s)===0?t('Khớp đến từng đồng. Mình kiểm tra lại rồi ghi dòng này.','An exact match. I’ll verify and save this row.'):
      t(`Chênh lệch ${signed(delta(s)!)} đồng. Mình ghi lại và đánh dấu cần kiểm tra.`,
        `A difference of ${signed(delta(s)!)} VND. I’ll save and flag it for review.`),3650)
  }
}
