import { clean } from './composer'
import type { Bank } from './bank'
import { previewRag } from './smartbotRag'

export const channels = ['Zalo', 'Facebook', 'Viber', 'Telegram'] as const
export type Channel = typeof channels[number]
export const isChannel = (value: unknown): value is Channel => channels.some(c => c === value)
const voice = 'SmartVoice'
const docs = 'SmartReader'
const social = 'vnSocial · Social Intelligence'
const bot = 'SmartBot · Channels'
export const vnptSkills = {
  stt: ['Speech to Text – STT', 'Audio → Text', '#0877c4'],
  tts: ['Text to Speech – TTS', 'Text → Voice', '#0877c4'],
  conversationSummary: ['Conversation Summarization', 'STT + GenAI', '#0877c4'],
  ocr: ['OCR', 'Scan → Text', '#00897b'],
  informationExtraction: ['Information Extraction', 'Template → Fields', '#00897b'],
  documentSummary: ['Document Summarization', 'Text → Summary', '#00897b'],
  vnSocial: ['vnSocial Account', 'Trending topics', '#7754cd'],
  sentiment: ['Sentiment Analysis API', 'Post → Sentiment', '#7754cd'],
  smartbotIn: ['SmartBot · Ingest', 'Message → Flow', '#1260b7'],
  smartbotRag: ['SmartBOT RAG', 'Question → Cited answer', '#1260b7'],
  smartbotReply: ['SmartBot · Reply', 'Response preview', '#1260b7'],
  smartbotNotify: ['SmartBot · Notify', 'Notification preview', '#1260b7'],
} as const

export type VnptSkill = keyof typeof vnptSkills
export const vnptNamesVi: Record<VnptSkill, string> = {
  stt: 'Giọng nói thành văn bản (STT)', tts: 'Văn bản thành giọng nói (TTS)',
  conversationSummary: 'Tóm tắt hội thoại', ocr: 'Nhận dạng văn bản (OCR)',
  informationExtraction: 'Trích xuất thông tin', documentSummary: 'Tóm tắt tài liệu',
  vnSocial: 'Tài khoản vnSocial', sentiment: 'API phân tích cảm xúc',
  smartbotIn: 'SmartBot · Nhận tin', smartbotReply: 'SmartBot · Trả lời', smartbotNotify: 'SmartBot · Thông báo',
  smartbotRag: 'SmartBOT RAG',
}
export const vnptKeys = Object.keys(vnptSkills) as VnptSkill[]
export const isVnpt = (value: unknown): value is VnptSkill =>
  typeof value === 'string' && Object.hasOwn(vnptSkills, value)
export const details: Record<VnptSkill, { family: string; help: string; sample?: string }> = {
  stt: {
    family: voice, help: 'Audio → Văn bản. Thử với lời thoại mẫu đã chép từ âm thanh.',
    sample: 'Khách hàng: Tôi cần bổ sung giấy tờ nào?\nChuyên viên: Vui lòng bổ sung chứng từ vận tải.',
  },
  tts: { family: voice, help: 'Văn bản → Giọng nói. Xem trước kịch bản đọc, chưa tạo tệp âm thanh.' },
  conversationSummary: { family: voice, help: 'Nội dung hội thoại → Bản tóm tắt bằng STT + GenAI.' },
  ocr: {
    family: docs, help: 'Nhận dạng ký tự từ ảnh chụp và tài liệu scan. Dùng lớp chữ mẫu để thử.',
    sample: 'Hồ sơ: TF-1041\nHóa đơn: INV-72\nChứng từ vận tải: Chờ bổ sung',
  },
  informationExtraction: { family: docs, help: 'Bóc tách thông tin từ các giấy tờ đã có mẫu. Thử các trường Hồ sơ, Hóa đơn và Chứng từ vận tải.' },
  documentSummary: { family: docs, help: 'Tóm tắt nội dung văn bản thành các ý chính.' },
  vnSocial: {
    family: social, help: 'Truy xuất thông tin chủ đề thịnh hành từ tài khoản vnSocial.',
    sample: 'Ngân hàng số | Ứng dụng dễ dùng\nHỗ trợ | Phản hồi chậm\nThanh toán | Đang bảo trì',
  },
  sentiment: { family: social, help: 'Phân tích cảm xúc bài đăng và bình luận. Gắn nhãn tích cực, trung lập hoặc tiêu cực.' },
  smartbotIn: {
    family: bot, help: 'Đưa tin nhắn mẫu từ Zalo, Facebook, Viber hoặc Telegram vào luồng chính.',
    sample: 'Tôi cần kiểm tra tình trạng hồ sơ mẫu TF-1041.',
  },
  smartbotRag: {
    family: 'SmartBot · Knowledge', help: 'Tra cứu câu hỏi theo mã hoặc chủ đề. Trả lời kèm nguồn tài liệu được phép xem.',
  },
  smartbotReply: { family: bot, help: 'Xem trước phản hồi của agent trên Zalo, Facebook, Viber hoặc Telegram.' },
  smartbotNotify: { family: bot, help: 'Tạo bản nháp thông báo cho Zalo, Facebook, Viber hoặc Telegram.' },
}
export const channelSkill = (key: unknown) => isVnpt(key) && details[key].family === bot
export const vnptSource = (key: unknown) => isVnpt(key) && details[key].sample !== undefined
export const vnptOutput = (key: unknown) => key === 'smartbotReply' || key === 'smartbotNotify'
export const messageTemplates = {
  smartbotReply: 'ATOMS đã nhận yêu cầu. Chuyên viên sẽ kiểm tra và phản hồi.',
  smartbotNotify: 'Thông báo nội bộ · {{text}}',
}
export const vnptIntelligence = (key: unknown) => isVnpt(key) && !channelSkill(key)

export function skillInfo(key: VnptSkill) {
  return 'VNPT · ' + details[key].family + ' · ' + details[key].help
}

// Deterministic previews only. Never dereference a file, URL, contact or provider account.
export function previewVnpt(key: VnptSkill, rows: string[], sample = '', channel: Channel = 'Zalo',
  policies?: Bank['policies']): string[] {
  if (channelSkill(key) && !isChannel(channel)) throw Error('Choose a SmartBot channel.')
  const input = vnptSource(key) ? sample.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : rows
  if (vnptSource(key) && !input.length) throw Error('Add sample data to ' + vnptSkills[key][0] + '.')
  switch (key) {
    case 'stt':
    case 'ocr':
    case 'vnSocial':
      return input
    case 'tts':
      return input.map(text => '[Voice script · Demo] ' + text)
    case 'conversationSummary':
    case 'documentSummary': {
      const unique = [...new Set(input.flatMap(row => row.split(/(?<=[.!?])\s+/)))]
      const prefix = key === 'conversationSummary' ? 'Hội thoại' : 'Tài liệu'
      return unique.length ? [prefix + ' · ' + unique.slice(0, 3).map(line => line.slice(0, 200)).join(' / ')] : []
    }
    case 'informationExtraction':
      return input.flatMap(line => {
        const match = line.match(/^([^:|=]{1,50})\s*[:|=]\s*(.+)$/)
        if (!match || !['ho so', 'hoa don', 'chung tu van tai', 'case', 'invoice', 'transport'].includes(clean(match[1].trim()))) return []
        return [match[1].trim() + ' = ' + match[2].trim()]
      })
    case 'sentiment':
      return input.map(line => {
        const text = clean(line)
        const label = /\b(cham|loi|te|khong tot|that vong|slow|bad|poor|failed)\b/.test(text) ? 'Tiêu cực'
          : /\b(de dung|tot|nhanh|hai long|tuyet|good|great|easy|fast)\b/.test(text) ? 'Tích cực' : 'Trung lập'
        return label + ' · ' + line
      })
    case 'smartbotIn':
      return input.map(line => '[' + channel + ' · Inbound] ' + line)
    case 'smartbotRag':
      return previewRag(input, policies)
    case 'smartbotReply':
    case 'smartbotNotify': {
      const action = key === 'smartbotReply' ? 'Reply' : 'Notify'
      const template = sample.trim() || messageTemplates[key]
      if (template.length > 600 || template.split('{{text}}').length > 2)
        throw Error('Use up to 600 characters and at most one {{text}} placeholder.')
      const prefix = '[' + channel + ' · ' + action + ' · Draft] '
      return input.map(line => prefix + template.replace('{{text}}', () => line.slice(0, 2000)))
    }
  }
}
