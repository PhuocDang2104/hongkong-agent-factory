import { createContext, useContext } from 'react'
export const Locale = createContext('en-HK')
export function useText() {
  const locale = useContext(Locale)
  return (en: string, zh: string) => (locale === 'zh-Hant-HK' ? zh : en)
}
export function time(value: string | Date = new Date()) {
  return new Date(value).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
const dictionary: Record<string, string> = {
  Intake: '收件',
  Drafting: '草擬',
  'Review desk': '覆核',
  Verification: '核實',
  'Normalize headers': '統一欄位名稱',
  WAITING_APPROVAL: '等待覆核',
  RECEIVED: '已接收',
  internal_task: '內部跟進',
  review_task: '專員覆核',
  manual_review: '人工檢查',
  RETURNED: '已退回',
  SKIPPED: '略過',
  RECEIPT: '已有收據',
  invoice: '商業發票',
  transport: '運輸單據',
  application: '貸款申請',
  statement: '銀行月結單',
  'case.received': '已接收個案',
  'check.started': '開始核實',
  'handoff.created': '移交文件',
  'approval.requested': '等待覆核',
  'task.created': '已建立工作',
  'action.blocked': '已阻止操作',
  'receipt.created': '已建立收據',
  'case.changed': '個案有更新',
  'case.skipped': '已略過',
  PENDING: '等待批准',
  REVOKED: '已撤銷',
  REJECTED: '已拒絕',
  INACTIVE: '已失效',
  ACTIVE: '使用中',
  EXPIRED: '已過期',
  REPLACED: '已換新版本',
  DOCUMENT_ADDED: '已新增文件',
  REVIEW_TASK: '專員覆核',
  INTERNAL_TASK: '內部跟進',
  BELOW_THRESHOLD: '未超過期限',
  ALREADY_SENT: '當日已發送',
  STALE_CASE: '個案已更新',
  CONTACT_DISABLED: '已停用聯絡',
  schedule: '排程',
  source: '資料來源',
  verify: '核對文件',
  contact: '聯絡政策',
  approval: '人工覆核',
  brief: '個案摘要',
  draft: '草擬提示',
  overdue: '逾期日數',
  inbox: '測試收件匣',
  skip: '略過',
  allowed: '允許',
  disabled: '停用',
  complete: '齊備',
  missing: '欠缺',
  yes: '是',
  no: '否',
  approved: '已批准',
}
export function useLabel() {
  const t = useText()
  return (s: string) =>
    t(
      s
        .replace(/[._]/g, ' ')
        .toLowerCase()
        .replace(/^./, (v) => v.toUpperCase()),
      dictionary[s] ?? s,
    )
}
