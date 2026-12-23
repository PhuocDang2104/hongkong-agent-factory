import { cases, type Day, type Idea } from './review'

export type ReviewTopic = 'summary' | 'evidence' | 'errors' | 'scope' | 'next' | 'privacy'
export type ReviewAnswer = { topic: ReviewTopic; text: string }

// Read-only, ephemeral help. Never pass the original report or user text to a tool.
export function explainReview(day: Day, idea: Idea | undefined, question: string, vi: boolean,
  previous?: ReviewTopic): ReviewAnswer {
  const q = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
  const say = (topic: ReviewTopic, vn: string, en: string) => ({ topic, text: vi ? vn : en })
  if (/\b(privacy|private|upload|recording|access|du lieu|rieng tu|ghi am|luu o dau|tai len)\b/.test(q))
    return say('privacy',
      'Báo cáo chỉ được đọc trong tab này. Trình duyệt có thể nhận dạng giọng nói trực tuyến. Chỉ dùng dữ liệu mẫu.',
      'The report stays in this tab. Your browser may process speech online. Use sample data only.')
  if (/\b(approve|accept|confirm|send|pay|post|deploy|activate|duyet|xac nhan|gui|thanh toan|ghi so|kich hoat)\b/.test(q))
    return say('scope',
      'Mình chỉ giải thích. Bạn tự duyệt phạm vi trên màn hình rồi kiểm tra bản nháp trong Query. Không có thao tác thanh toán hoặc ghi sổ.',
      'I can only explain. Review the scope on screen, then check the draft in Query. No payments or ledger writes are available.')
  if (day.zalo && /\b(error|errors|loi|ngoai le|bat thuong)\b/.test(q))
    return say('errors', 'Có ' + day.errors + ' thao tác lẻ. Kiểm tra lại các dòng Excel trước khi duyệt.',
      day.errors + ' actions were not paired. Check the Excel rows before review.')
  if (/\b(error\w*|exception\w*|fail\w*|loi|ngoai le|that bai|bat thuong)\b/.test(q))
    return say('errors',
      'Số tín hiệu lỗi là ' + day.errors + '. Hãy đối chiếu kết quả lưu trên ứng dụng gốc trước khi thử lại. Không tự động xử lý ngoại lệ.',
      'Error signals recorded: ' + day.errors + '. Check the original save result before retrying. Exceptions require manual review.')
  if (!idea)
    return say('evidence', 'Chưa đủ bằng chứng. Cần ít nhất hai lượt lặp phù hợp. Kiểm tra lại các dòng đã chọn hoặc thử ca mẫu.',
      'There is no supported proposal yet. Check the selected rows or try the sample. At least two matching runs are required.')
  const [name, vn, purpose, goal] = cases[idea.kind]
  if (/\b(next|how to|query|what now|tiep|lam sao|cach nao|tao agent|bat dau)\b/.test(q))
    return say('next',
      'Đóng hội thoại, kiểm tra đề xuất ' + vn + ' và xác nhận phạm vi nếu phù hợp. Mở trong Factory Query để sửa và thử với dữ liệu mẫu.',
      'End this call, review ' + name + ' and confirm the scope if it fits. Open Factory Query to edit and test with sample data.')
  if (/\b(why|evidence|repeat\w*|how many|bao nhieu|may lan|tai sao|vi sao|bang chung|lap lai)\b/.test(q) ||
    (previous === 'summary' && /\b(more|chi tiet|noi ro)\b/.test(q)))
    return say('evidence',
      vn + ' có ' + idea.repeats + ' lượt phù hợp. Ngưỡng là hai lượt. Cần kiểm tra kết quả thực tế vì thao tác lặp chưa chứng minh dữ liệu đúng.',
      name + ' has ' + idea.repeats + ' matching runs. The minimum is two. Repeated actions alone cannot establish that the data is correct.')
  if (/\b(scope|agent|tool|automate|pham vi|cong cu|tu dong|de xuat)\b/.test(q))
    return say('scope', vn + '. ' + goal, name + '. ' + purpose)
  if (day.zalo) return say('summary',
    'Có ' + idea.repeats + ' lượt sao chép từ Zalo rồi thêm dòng vào Excel. Mình có thể giúp tạo bảng nháp để bạn kiểm tra.',
    'There were ' + idea.repeats + ' Zalo copies followed by new Excel rows. You can review a draft table in Query.')
  return say('summary',
    'Ca từ ' + day.from + ' đến ' + day.to + ' có ' + idea.repeats + ' lượt phù hợp với đề xuất ' + vn +
    '. Số tín hiệu lỗi là ' + day.errors + '. Bạn muốn nghe bằng chứng hay bước tiếp theo?',
    'From ' + day.from + ' to ' + day.to + ', ' + idea.repeats + ' runs matched ' + name +
    '. Error signals recorded: ' + day.errors + '. Would you like the evidence or the next step?')
}
