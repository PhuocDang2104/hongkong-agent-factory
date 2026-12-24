import type { NativeSkill } from './recipes'
import type { Tool } from './skillCatalog'

const formats: Record<NativeSkill, [string, string]> = {
  hitl: ['Result from the preceding task', 'Approved result, or stop on rejection'],
  x: ['Sample X posts', 'One row per post'],
  facebook: ['Sample Facebook posts and image captions', 'Posts with image labels'],
  linkedin: ['Sample company posts', 'Company updates'],
  rss: ['Sample feed entries', 'Topic and headline pairs'],
  input: ['Multiline sample text', 'One item per line'],
  imageInput: ['PNG / JPEG · 5 MB', 'Editable OCR text'],
  textInput: ['Pasted text or TXT / CSV', 'Reviewed UTF-8 text'],
  tableReport: ['Reviewed synthetic text', 'Summary and up to 20 rows with source quotes'],
  vision: ['Rows with [Image] annotations', 'Image labels as text'],
  extract: ['Posts or headlines', 'Plain text without hashtag markers'],
  parse: ['Topic and title pairs', 'Rows with normalized separators'],
  merge: ['Two or more streams of rows', 'One combined stream'],
  unique: ['Rows with repeated values', 'Distinct rows'],
  filter: ['Rows and comma-separated keywords', 'Matching rows'],
  limit: ['Rows and a limit from 1 to 100', 'The first N rows'],
  analyze: ['Current stories and previously seen items', 'New stories only'],
  model: ['New stories from the novelty agent', 'Formatted brief or counts by topic'],
  stt: ['Audio · sample transcript', 'Transcribed text'],
  tts: ['Text to read aloud', 'Voice script preview'],
  conversationSummary: ['Conversation transcript', 'STT + GenAI summary preview'],
  ocr: ['Photo or scan · sample text layer', 'Recognized document text'],
  informationExtraction: ['Text from a known document template', 'Named fields and values'],
  documentSummary: ['Document text', 'Summary of key points'],
  vnSocial: ['Sample vnSocial topic feed', 'Trending topics'],
  sentiment: ['Social posts and comments', 'Positive, neutral or negative labels'],
  smartbotIn: ['Sample message from a selected channel', 'Message text for the workflow'],
  smartbotRag: ['Question with a policy code or topic, one per line', 'Cited answer or request for a document ID'],
  smartbotReply: ['Agent output and reply template', 'Channel reply preview'],
  smartbotNotify: ['Event or agent result', 'Notification draft'],
}

const formatsVi: Record<NativeSkill, [string, string]> = {
  hitl: ['Kết quả của bước trước', 'Kết quả đã duyệt, hoặc dừng nếu bị từ chối'],
  x: ['Bài đăng mẫu trên X', 'Mỗi dòng một bài đăng'],
  facebook: ['Bài đăng mẫu trên Facebook và chú thích ảnh', 'Bài đăng kèm nhãn ảnh'],
  linkedin: ['Bài đăng mẫu của doanh nghiệp', 'Cập nhật của doanh nghiệp'],
  rss: ['Tin mẫu từ nguồn RSS', 'Cặp chủ đề và tiêu đề'],
  input: ['Văn bản mẫu nhiều dòng', 'Mỗi dòng một mục'],
  imageInput: ['PNG / JPEG · 5 MB', 'Văn bản OCR có thể chỉnh sửa'],
  textInput: ['Văn bản hoặc TXT / CSV', 'Văn bản UTF-8 đã kiểm tra'],
  tableReport: ['Văn bản giả lập đã kiểm tra', 'Tóm tắt và tối đa 20 dòng kèm trích dẫn'],
  vision: ['Các dòng có chú thích [Image]', 'Nhãn ảnh dạng văn bản'],
  extract: ['Bài đăng hoặc tiêu đề', 'Văn bản đã bỏ dấu thăng'],
  parse: ['Cặp chủ đề và tiêu đề', 'Các dòng có dấu phân cách đã chuẩn hóa'],
  merge: ['Từ hai luồng dữ liệu trở lên', 'Một luồng dữ liệu đã gộp'],
  unique: ['Các dòng trùng lặp', 'Các dòng duy nhất'],
  filter: ['Dữ liệu và từ khóa phân cách bằng dấu phẩy', 'Các dòng khớp từ khóa'],
  limit: ['Dữ liệu và giới hạn từ 1 đến 100', 'N dòng đầu tiên'],
  analyze: ['Tin hiện tại và tin đã đọc', 'Chỉ tin mới'],
  model: ['Tin mới từ agent lọc tin', 'Bản tin hoặc số tin theo chủ đề'],
  stt: ['Đoạn ghi âm có bản chép lời mẫu', 'Văn bản chép lời'],
  tts: ['Văn bản cần đọc', 'Bản xem trước lời đọc'],
  conversationSummary: ['Bản chép lời hội thoại', 'Bản tóm tắt bằng STT và GenAI'],
  ocr: ['Ảnh hoặc bản quét có lớp văn bản mẫu', 'Văn bản nhận dạng được'],
  informationExtraction: ['Văn bản từ tài liệu theo mẫu', 'Tên trường và giá trị'],
  documentSummary: ['Nội dung tài liệu', 'Bản tóm tắt các ý chính'],
  vnSocial: ['Nguồn chủ đề mẫu của vnSocial', 'Chủ đề thịnh hành'],
  sentiment: ['Bài đăng và bình luận', 'Nhãn tích cực, trung lập hoặc tiêu cực'],
  smartbotIn: ['Tin nhắn mẫu từ kênh đã chọn', 'Nội dung tin nhắn cho quy trình'],
  smartbotRag: ['Mỗi dòng một câu hỏi kèm mã hoặc chủ đề', 'Câu trả lời có trích dẫn hoặc yêu cầu mã tài liệu'],
  smartbotReply: ['Kết quả của agent và mẫu trả lời', 'Bản xem trước phản hồi trên kênh'],
  smartbotNotify: ['Sự kiện hoặc kết quả của agent', 'Thông báo nháp'],
}

export function skillIO(item: Tool, vi = false) {
  const key = typeof item === 'string' ? item : item.base
  const [input, output] = key ? (vi ? formatsVi : formats)[key]
    : vi ? ['Mỗi dòng một mục', 'Các dòng đã xử lý'] : ['One text item per line', 'Processed rows']
  if (typeof item === 'string' || !item.steps.length) return [input, output]
  return [input, item.steps.some(step => step.op === 'email')
    ? (vi ? 'Địa chỉ email đã trích xuất' : 'Extracted email addresses')
    : output + (vi ? ' · quy tắc riêng' : ' · custom rules')]
}
