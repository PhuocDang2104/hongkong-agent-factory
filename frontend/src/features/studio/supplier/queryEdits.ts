import { retarget } from './flow'
import { defaults, type Config } from './types'
import type { ParameterEdit } from '../shared'
import { clean } from '../composer'

// Shortcuts are typed proposals too. Match the whole instruction, retain duplicates,
// and leave natural language, mixed requests and unrecognized clauses to the advisor.
export function directParameters(prompt:string):ParameterEdit[]|undefined{
  const parts=clean(prompt.normalize('NFKC')).trim().replace(/[.!]$/,'')
    .split(/\s*(?:[,;]|\b(?:and|then|va|roi|sau do)\b)\s*/)
  if(!parts.length||parts.length>6)return
  const edits:ParameterEdit[]=[]
  for(const part of parts){
    const cap=part.match(/^(?:limit(?: to)?|gioi han(?: con)?) (\d{1,3})(?: rows?| dong)?$/)
    const threshold=part.match(/^(remind|nhac|filter|loc) (?:after |from |at least |tu |it nhat )?(\d{1,3}) (?:days?|ngay)$/)
    if(cap)edits.push({target:'limit',value:Number(cap[1])})
    else if(threshold)edits.push({target:/remind|nhac/.test(threshold[1])?'reminderDays':'minDays',value:Number(threshold[2])})
    else return
  }
  return edits
}

export type SupplierReply = {
  reply: string
  config?: Config
  kind: 'explain' | 'edit' | 'guard' | 'clarify'
  topic: string
}

const switches = [
  {key:'mail', name:'Mail inbox', match:/\b(inbox|mail source|incoming (?:mail|email)|hop thu|thu den|nguon email)\b/},
  {key:'mailSummary', name:'AI Summary', match:/\b(ai summary|conversation summarization|ai tom tat)\b/},
  {key:'extract', name:'AI Extract', match:/\b(extract(?:ion)?|trich xuat|boc tach)\b/},
  {key:'gmail', name:'Gmail', match:/\b(gmail|drafts?|nudger|soan thu|soan mail|soan email|thu nhac)\b/},
] as const
const disable = /\b(remove|disable|delete|drop|turn off|disconnect|bo(?! loc)|tat(?! ca)|xoa|go(?! to)|ngat)\b/
const enable = /\b(enable|add|restore|turn on|reconnect|bring back|them|bat|khoi phuc|gan lai|noi lai)\b/

export const timeText = (hour: number, minute=0) => String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0') + ' HKT'

// Parse edits to the draft only. The caller decides whether to persist one atomic patch.
// Nothing in this module can approve, send, run, arm a schedule or change access rights.
export function editSupplier(q: string, config: Config, vi: boolean): SupplierReply | undefined {
  const t = (v:string, e:string) => vi ? v : e
  const clarify = (topic:string, reply:string):SupplierReply => ({topic, reply, kind:'clarify'})
  const summaries:string[] = []
  const patch: Partial<Config> = {}
  const describe = (topic:string, change:Partial<Config>, note:string):SupplierReply => ({
    kind:'edit', topic, config:retarget(config,{...config,...change}),
    reply: t('**Bản nháp** · ', '**Draft** · ') + note + '\n\n' +
      t('Chọn **Chạy thử** để kiểm tra trước khi duyệt chạy.', 'Select **Preview** to check the changes before approving a run.'),
  })

  if (/^(?:please |hay )?(?:restore defaults|reset (?:the )?(?:workflow|settings|draft)|khoi phuc (?:cau hinh )?mac dinh|dat lai cau hinh)$/.test(q)) {
    return describe('reset',defaults,t('Đã khôi phục cấu hình mặc định.', 'Restored the default settings.'))
  }
  if (/^(?:please |hay )?(?:clear|reset|remove|xoa|bo|dat lai) (?:all |tat ca |cac )?(?:filters?|bo loc)$/.test(q)) {
    return describe('filter',{minDays:0,limit:defaults.limit,activeOnly:false,readyOnly:false,owner:''},
      t('Đã xóa các bộ lọc. Lịch và quyền duyệt được giữ nguyên.', 'Cleared filters and kept the schedule and approvals.'))
  }

  // Do not apply one half of an ambiguous or contradictory instruction.
  const parts = q.split(/\s*(?:[,;]|\b(?:and|then|va|roi|sau do)\b)\s*/).filter(Boolean)
  const topics = new Set<string>()
  for (const part of parts) {
    const changes: Partial<Config> = {}
    const set = (topic:string, delta:Partial<Config>, note:string) => {
      Object.assign(changes,delta)
      topics.add(topic)
      summaries.push(note)
    }
    const removing = disable.test(part)
    const adding = enable.test(part)
    const nodes = switches.filter(s=>s.match.test(part))
    const hasToggle = (removing || adding) && nodes.length
    if (hasToggle) {
      if (removing === adding || nodes.length !== 1 || /\b(filter|bo loc|field|column|cot|nguoi nhan)\b/.test(part))
        return clarify('node',t('Hãy nêu một bước và chọn bật hoặc tắt.', 'Name one step and choose enable or disable.'))
      const node = nodes[0]
      const value = !removing
      const branch = node.key === 'gmail' ? t(' Nhánh soạn thư và duyệt từng thư sẽ '+(value?'hiện lại.':'ẩn đi.'),
        value ? ' The draft and approval branch is visible again.' : ' The draft and approval branch is hidden.') : ''
      set('node',{[node.key]:value},(value?t('Đã bật ','Enabled '):t('Đã tắt ','Disabled ')) + '**' + node.name + '**.' + branch)
    }
    if (/\b(?:clear|remove|reset|bo|xoa) (?:the |bo loc )?(?:owner|nguoi phu trach)(?: filter)?$/.test(part)) {
      set('filter',{owner:''},t('Đã xóa bộ lọc người phụ trách.', 'Cleared the owner filter.'))
    } else {
      const owner = part.match(/(?:^|\b(?:filter by |for |loc theo |chi giu |chi lay |set |doi |chi ))(?:owner|nguoi phu trach|owned by|phu trach|nhom|team)(?:\s+(?:to|la|thanh|bang|is)|\s*[:=])?\s+([a-z][a-z -]{0,39})$/)
      if (owner && !/\b(filter|contains|phai|not|except|tru|or|hoac|change|only|remove|delete|xoa|bo)\b/.test(owner[1])) {
        const name = owner[1].replace(/\b[a-z]/g,c=>c.toUpperCase())
        set('filter',{owner:name},t('Người phụ trách hoặc nhóm có tên chứa ','Owner or team contains ') + '**'+name+'**.')
      }
    }
    if (/\b(include inactive|all suppliers|all vendors|ca nha cung cap ngung|gom ca.*(?:inactive|ngung hoat dong)|tat ca nha cung cap|bo loc active)\b/.test(part)) {
      set('filter',{activeOnly:false},t('Hiện cả nhà cung cấp ngừng hoạt động.', 'Included inactive suppliers.'))
    } else if (/\b(active only|only (?:show |keep |include )?active|(?:active suppliers?|active vendors?) only|exclude inactive|(?:loai|an).*ngung hoat dong|(?:chi|loc).*(?:active|hoat dong))\b/.test(part)) {
      set('filter',{activeOnly:true},t('Chỉ giữ nhà cung cấp đang hoạt động.', 'Kept active suppliers only.'))
    }
    if (/\b(include pending|all statuses|tat ca trang thai|bo loc ready|hien ca ho so dang cho)\b/.test(part)) {
      set('filter',{readyOnly:false},t('Đã mở bộ lọc cho mọi trạng thái.', 'Included all statuses.'))
    } else if (/\b(ready(?: to sign)? only|only (?:show |keep |include )?(?:the )?ready|(?:chi|loc).*(?:san sang ky|du dieu kien ky|ready to sign))\b/.test(part)) {
      set('filter',{readyOnly:true},t('Chỉ giữ hồ sơ sẵn sàng ký.', 'Kept Ready to sign rows only.'))
    }
    if (/\d+\s*(?:-|to|den|or|hoac)\s*\d+\b/.test(part) ||
        /\b(?:limit|gioi han|top)\b.*\b(?:limit|gioi han|top)\b/.test(part))
      return clarify('scope',t('Hãy chọn một giá trị cho mỗi trường.', 'Choose a single value per field.'))
    const days = part.match(/(-?\d+(?:\.\d+)?)\s*(?:days?|ngay)\b/)
    if (days) {
      const reminder = /\b(remind\w*|nudg\w*|nhac|drafts?|soan thu)\b/.test(part)
      if (/\b(under|less than|at most|within|toi da|it hon|duoi|trong vong)\b/.test(part))
        return clarify('range',t('Bộ lọc hiện hỗ trợ số ngày chờ tối thiểu. Bạn muốn đặt từ bao nhiêu ngày?', 'The filter accepts a minimum age. How many days should a case have waited?'))
      const value = Number(days[1]) + Number(/\b(over|older than|more than|qua|tren|hon)\b/.test(part))
      if (!Number.isInteger(value) || Number(days[1]) < 0 || value > 365)
        return clarify('range',t('Nhập số ngày nguyên từ 0 đến 365.', 'Use a whole number of days from 0 to 365.'))
      if (reminder) set('reminder',{reminderDays:value},t('Soạn lời nhắc từ ngày chờ thứ ','Draft reminders starting at day ')+value+'.')
      else set('filter',{minDays:value},t('Lọc hồ sơ chờ ít nhất ','Minimum wait is ')+value+t(' ngày.',' days.'))
    }
    const oldest = part.match(/\b(?:cho (?:toi|minh)|lay|hien thi|giu|show(?: me)?|list)\s+(-?\d+)\s+(?:ho so (?:dang )?(?:cho )?lau nhat|oldest (?:contracts|cases|records))\b/)
    const limit = oldest ?? part.match(/\b(?:limit(?: (?:the )?(?:sheet|output))?(?: to)?|top|first|maximum|max|toi da|gioi han(?: con)?|chi lay|giu lai)\s+(-?\d+(?:\.\d+)?)(?![\d.]|\s*(?:ngay|days?|hours?|gio)\b)/)
    if (limit) {
      const value = Number(limit[1])
      if (!Number.isInteger(value) || value < 1 || value > 100)
        return clarify('range',t('Chọn giới hạn từ 1 đến 100 dòng.', 'Set a limit from 1 to 100 rows.'))
      if (oldest) set('filter',{limit:value,sort:'age'},
        t('Giữ '+value+' hồ sơ chờ lâu nhất.', 'Keep the '+value+' longest waiting cases.'))
      else set('filter',{limit:value},t('Giới hạn bảng ở ','Sheet limit is ')+value+t(' dòng.',' rows.'))
    }
    if (/\b(sort|order by|oldest first|sap xep|xep theo|uu tien)\b/.test(part)) {
      if (/\b(supplier|vendor|nha cung cap|alphabetically)\b/.test(part))
        set('sort',{sort:'supplier'},t('Xếp theo tên nhà cung cấp.', 'Sorted by supplier name.'))
      else if (/\b(oldest|age|longest|lau nhat|so ngay|cho lau)\b/.test(part))
        set('sort',{sort:'age'},t('Ưu tiên hồ sơ chờ lâu nhất.', 'Sorted by longest wait first.'))
      else return clarify('sort',t('Bạn muốn xếp theo tên nhà cung cấp hay số ngày chờ?', 'Sort by supplier name or longest wait?'))
    }
    const language = part.match(/\b(english|vietnamese|tieng anh|tieng viet)\b/)
    if (language && /\b(email|mail|thu|draft\w*|language|ngon ngu|gmail|nhac)\b/.test(part)) {
      if (!['english','tieng anh'].includes(language[0]))
        return clarify('language', 'Reminders are available in English only.')
      set('language',{language:'en'},'Draft in English.')
    }
    if (/\b(schedule|daily|morning|every day|moi ngay|buoi sang|moi sang|gio chay|doi gio|dat gio|chay luc|lich)\b/.test(part)) {
      const time = part.match(/(-?\d+)(?::(\d+)|h(\d*)|\s*gio)?\s*(am|pm|sang|chieu|toi)?\b/)
      if (days || limit || (time && /\d/.test(part.replace(time[0],''))))
        return clarify('time',t('Hãy đặt giờ chạy và điều kiện lọc thành hai yêu cầu riêng.', 'Please set the run time and filters separately.'))
      if (!time || Number(time[2] || time[3] || 0) !== 0 || /\b(utc|gmt|pst|est|rui|ruoi|phut|minutes?|seconds?)\b|\d\.\d/.test(part))
        return clarify('time',t('Chọn giờ tròn theo giờ Hong Kong, ví dụ 08:00 HKT. Chỉnh phút trong lịch trên Canvas.', 'Choose a whole hour in Hong Kong time here. To set minutes, click the schedule on Canvas.'))
      const n = Number(time[1])
      if (time[4] && (n < 1 || n > 12) || n < 0 || n > 23)
        return clarify('time',t('Giờ chạy hợp lệ từ 00 đến 23 HKT.', 'Choose an hour from 00 to 23 HKT.'))
      const hour = time[4] ? n % 12 + (['pm','chieu','toi'].includes(time[4]) ? 12 : 0) : n
      set('time',{hour,...(config.minute ? {minute:0} : {})},t('Giờ đề xuất là ','Proposed run time is ')+timeText(hour)+'. '+t('Bạn cần tự bật lịch sau khi duyệt.', 'Enable the schedule yourself after approval.'))
    }
    if (!Object.keys(changes).length) {
      if (parts.length > 1 && summaries.length) return clarify('scope',t('Một phần yêu cầu chưa rõ. Vui lòng tách từng thay đổi.', 'Part of this request is unclear. Please separate the changes.'))
      return
    }
    if (Object.keys(changes).some(k=>Object.hasOwn(patch,k)))
      return clarify('scope',t('Một trường có hai thay đổi. Hãy chọn một giá trị.', 'One field has two changes. Choose a single value.'))
    Object.assign(patch,changes)
  }
  if (summaries.length) return describe(topics.size === 1 ? [...topics][0] : 'multiple',patch,summaries.join(' '))
}
