import type {Localize} from '../learn/contracts'
import {another,delta,formula,money,next,selected,signed,type Command,type State} from './model'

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

// Captions and narration share the same filter. A person can still request the current hint.
export function explains(s:State){
  if(!s.plan||s.status==='finished'||s.issue)return true
  const step=next(s)
  return step==='price'||step==='save'
}

export function cue(s:State,t:Localize){
  const {code,billed,invoice}=s.message
  const step=next(s)
  const text=(title:string,body:string,ms=2700)=>({title,body,ms})
  if(s.issue){
    const descriptions={
      planner:t('ATOMS chưa nhận được kế hoạch hợp lệ. Chưa có thao tác nào được chạy.',
        'ATOMS has no verified action plan yet. Nothing has run.'),
      unknown:t(`Không có ${code} trong Database. Cần kiểm tra lại mã đơn mua trước khi ghi.`,
        `Database has no ${code}. Check the order number before saving.`),
      duplicate:t(`${invoice} đã có trong Sheets. Dòng cũ được giữ nguyên để tránh ghi trùng.`,
        `${invoice} is already in Sheets. The existing row was kept.`),
      stale:t('Nguồn dữ liệu đã thay đổi. Tải lại trang để lấy phiên bản mới.','Source data changed. Reload to get the new version.'),
      network:t('Chưa kiểm tra được kết quả. Có thể thử lại mà không ghi trùng.','Could not verify the result. Retry without duplicating the row.'),
      mismatch:t('Kết quả chưa khớp với dữ liệu gốc. Dòng này chưa được ghi.','The result did not match the source. No row was saved.'),
      wrong:t('Giá trị chưa khớp với nguồn. Dùng nút dán ở ô đang chọn để lấy đúng dữ liệu.','This does not match the source. Use the paste control to copy the original value.'),
      earlier:t('Chọn bước đang được đánh dấu trước.','Complete the highlighted step first.'),
      formula:t(`Thử nhập ${formula(s,'forward')} hoặc ${formula(s,'reverse')}.`,`Try ${formula(s,'forward')} or ${formula(s,'reverse')}.`),
      edited:t('Nội dung đã nhập được giữ nguyên. Để tiếp tục, hãy sửa ô đang chọn hoặc dùng nút dán.',
        'Your edit is saved. To continue, edit the selected cell or use its paste button.'),
      limit:t('Bảng mẫu đã đủ 40 dòng. Hãy bắt đầu lại.','This practice sheet holds 40 rows. Start again.')
    }
    return text(t('Cần kiểm tra','Needs attention'),descriptions[s.issue])
  }
  if(s.status==='ready')return text(t('Sẵn sàng','Ready'),t('Chọn một hóa đơn mới để chạy agent đã lưu.',
    'Choose a new invoice to run your saved agent.'))
  if(s.status==='planning')return text(t('ATOMS đang chuẩn bị','Preparing actions'),
    t(`Đang áp dụng các bước đã học cho ${invoice}.`,`Applying the learned steps to ${invoice}.`))
  if(s.status==='checking')return text(t('Kiểm tra kết quả','Checking the result'),
    t('Đối chiếu lại đơn mua và phép tính trước khi lưu.','Checking the order and the calculation before saving.'))
  if(step==='another')return text(t('Đến lượt ATOMS','ATOMS takes over'),
    t(`ATOMS đã học ${s.recipe.length} thao tác từ ${invoice}. Tiếp theo, con trỏ xanh sẽ cho thấy cách ATOMS tự đối soát ${another(s)?.invoice} với mã đơn mua và số tiền mới.`,
      `ATOMS learned ${s.recipe.length} actions from ${invoice}. Follow the blue cursor as ATOMS checks ${another(s)?.invoice} using a different order and amount.`),5700)
  if(!step){
    const d=delta(s)??0
    return text(d?t('Cần kiểm tra','Review needed'):t('Khớp','Matched'),
      t(`${invoice} đã được ghi vào dòng ${s.line}. ${d?'Chênh lệch '+signed(d)+' ₫. Dòng này được đánh dấu để kiểm tra.':'Hai số tiền khớp nhau.'}`,
        `${invoice} is in row ${s.line}. ${d?'Difference '+signed(d)+' VND. Flagged for review.':'The amounts match.'}`))
  }
  const title=label(step,t)
  switch(step){
    case 'read':return s.plan?text(title,t(`Hóa đơn ${invoice} tham chiếu đơn mua ${code}.`,`Invoice ${invoice} refers to order ${code}.`)):text(title,t(
      `Người dùng lấy mã hóa đơn ${invoice}, mã đơn mua ${code} và số tiền từ tin nhắn.`,
      `The user reads invoice ${invoice}, order ${code} and the amount from the message.`),3900)
    case 'database':return text(title,t('Giá trị đơn mua được tra trong Database.','Database provides the original order total.'))
    case 'messages':return text(title,t('Tin nhắn chứa thông tin hóa đơn gốc.','The message contains the original invoice details.'))
    case 'search':return text(title,t(`Mã ${code} được dán vào ô tìm kiếm.`,`${code} is pasted into the search field.`))
    case 'lookup':return text(title,t('Đơn mua được tìm theo mã, bất kể vị trí của dòng.','The order is matched by code, regardless of row position.'))
    case 'price':return text(title,t(
      `${code} có giá trị ${money(selected(s)?.amount??0)} ₫. Đây là số tiền dùng để đối chiếu.`,
      `The reference amount for ${code} is ${money(selected(s)?.amount??0)} VND.`),3200)
    case 'sheets':return text(title,t('Mỗi hóa đơn được ghi vào một dòng riêng trong Sheets.','Each invoice gets its own row in Sheets.'))
    case 'invoice':return text(title,t(`Cột A lưu ${invoice} để kiểm tra trùng.`,`Column A stores ${invoice} to check for duplicates.`),2100)
    case 'po':return text(title,t(`Cột B liên kết hóa đơn với ${code}.`,`Column B links the invoice to ${code}.`),2100)
    case 'billed':return text(title,t(`Cột C lấy ${money(billed)} ₫ từ tin nhắn.`,`Column C gets ${money(billed)} VND from the message.`),2250)
    case 'amount':return text(title,t('Cột D lấy giá trị đơn mua từ Database.','Column D uses the amount from Database.'),2100)
    case 'forward':case 'reverse':return text(title,t(
      step==='forward'?'Cột E tính tiền hóa đơn trừ giá trị đơn mua.':'Cột E tính giá trị đơn mua trừ tiền hóa đơn.',
      step==='forward'?'Column E subtracts the order total from the invoice.':'Column E subtracts the invoice from the order total.'),3300)
    case 'save':{
      const gap=billed-(selected(s)?.amount??billed)
      return text(title,!gap?t('Hai số tiền khớp nhau. Dòng này được lưu với trạng thái “Khớp”.','The totals agree. The row will be saved as matched.'):
        t(`Hóa đơn ${gap>0?'cao':'thấp'} hơn đơn mua ${money(Math.abs(gap))} ₫. Cần kiểm tra lại số tiền.`,
          `The invoice is ${money(Math.abs(gap))} VND ${gap>0?'above':'below'} the order. Check the amount.`),4200)
    }
  }
}
