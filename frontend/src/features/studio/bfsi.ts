import { recordLabel } from './recordCopy'
import type { Bank } from './bank'

type Entry = { code: string; policy: string }
type Cash = Entry & { terminal: string; date: string; opening:number; load:number; dispensed:number; counted:number|null }
type Journal = Entry & { terminal:string; date:string; journal:number|null; switch:number; debit:number; reversed:number; postings:number }
export type Registers = {
  terminals: (Entry & { zone:string; owner:string })[]
  balances: Cash[]
  journals: Journal[]
  disputes: (Entry & { transaction:string; opened:string; state:string; evidence:boolean; owner:string })[]
  findings: (Entry & { unit:string; control:string; cycle:string; severity:string })[]
  actions: (Entry & { finding:string; owner:string; due:string; state:string; revision:number })[]
  proofs: (Entry & { action:string; reviewer:string; validTo:string; revision:number })[]
  grants: (Entry & { holder:string; scope:string; unit:string; system:string; duty:string; revoked:boolean; validTo:string })[]
}
export const extraReports = {
  cash: ['TM-13','ATM cash proof','Cash register'],
  journal: ['GD-14','ATM journal match','Switch · Ledger'],
  disputes: ['TS-15','Withdrawal disputes','Tickets · Journal'],
  forecast: ['TQ-16','ATM cash forecast','3-day cash history'],
  deadlines: ['KN-17','Remediation deadlines','Findings · Actions'],
  evidence: ['BC-18','Closure evidence','Actions · Evidence'],
  access: ['PQ-19','Entitlement review','Access grants'],
  recurrence: ['TL-20','Recurring findings','Control · Review cycle'],
} as const
export type Extra = keyof typeof extraReports
export const briefs: Record<Extra, [string,string]> = {
  cash: ['Cân quỹ ATM bằng cách đối chiếu tiền thực tế với số dư dự kiến.', 'Reconcile ATM cash against opening balances, loads and withdrawals.'],
  journal: ['Đối chiếu nhật ký ATM với dữ liệu switch và số tiền ghi nợ sau khi hoàn tiền.', 'Match ATM journals to switch records and net ledger debits.'],
  disputes: ['Ưu tiên tra soát các yêu cầu rút tiền chờ lâu, thiếu chứng từ hoặc có bất thường.', 'Prioritize withdrawal disputes by age, evidence and journal exceptions.'],
  forecast: ['Dự báo tiếp quỹ ATM cho hai ngày tới.', 'Forecast ATM cash coverage for the next two days.'],
  deadlines: ['Xếp các kiến nghị quá hạn theo mức độ nghiêm trọng và số ngày trễ.', 'Rank overdue findings by severity and days late.'],
  evidence: ['Kiểm tra bằng chứng còn hạn, đúng phiên bản và có người duyệt độc lập.', 'Check closure evidence, revision and reviewer independence.'],
  access: ['Rà soát quyền hết hạn, sai đơn vị hoặc cho phép cùng một người lập và duyệt.', 'Review access grants for expiry, unit changes and conflicting duties.'],
  recurrence: ['Tìm lỗi tái diễn qua nhiều kỳ kiểm tra.', 'Find recurring findings across review cycles.'],
}
export const templates = {
  atm: ['cash','journal','disputes','forecast'],
  compliance: ['deadlines','evidence','access','recurrence'],
} as const
export function duties(bank: Bank): readonly Extra[] {
  return bank.terminals ? templates.atm : bank.findings ? templates.compliance : []
}
export function classify(key: string): Extra|undefined {
  if (/du bao.*(quy|atm)|tiep quy|cash (forecast|coverage|runway)|forecast atm/.test(key) && !/can quy/.test(key)) return 'forecast'
  if (/tra soat.*(atm|rut tien)|withdrawal dispute|atm dispute|khieu nai.*atm/.test(key)) return 'disputes'
  if (/nhat ky.*atm|doi (soat|chieu).*atm|atm journal|switch.*ledger/.test(key)) return 'journal'
  if (/can quy|kiem quy|ton quy|reconcile atm cash|atm cash proof/.test(key)) return 'cash'
  if (/tai dien|lap lai.*kiem tra|recurring findings|repeat findings/.test(key)) return 'recurrence'
  if (/bang chung|chung cu.*khac phuc|closure evidence|closure proof/.test(key)) return 'evidence'
  if (/kien nghi|khac phuc.*qua han|overdue (findings|actions)|remediation/.test(key)) return 'deadlines'
  if (/ra soat quyen|kiem tra quyen|xung dot quyen|phan quyen sai|access grants|entitlement|segregation of duties/.test(key)) return 'access'
}
const money = (v:number) => v.toLocaleString('vi-VN') + ' VND'
const cashGap = (b:Cash) => b.counted === null ? null : b.counted - (b.opening + b.load - b.dispensed)
function journalProblem(tx: Journal, vi:boolean) {
  const net = tx.debit - tx.reversed
  const reasons = []
  if (tx.journal === null) reasons.push(vi ? 'Thiếu nhật ký' : 'Missing journal')
  if (tx.postings !== 1) reasons.push(vi ? 'Ghi sổ lặp' : 'Duplicate posting')
  if (tx.journal !== null && tx.journal !== net) reasons.push('Δ GL ' + money(net-tx.journal))
  if (tx.switch !== net) reasons.push('Δ switch ' + money(tx.switch-net))
  return reasons.join(' · ')
}
const days = (since:string, to:string) => (Date.parse(to)-Date.parse(since))/86400000
function weekdays(since:string, to:string) {
  let count=0
  const left = days(since,to)
  for (let d=1; d<=left; d++) {
    const weekday = new Date(Date.parse(since)+86400000*d).getUTCDay()
    if (weekday !== 0 && weekday !== 6) count++
  }
  return count
}

export function runReport(bank: Bank, report:Extra, vi:boolean): string[] {
  if (!duties(bank).includes(report)) throw Error(vi ? 'Hãy chọn vai trò phù hợp.' : 'Select the corresponding role.')
  const date = bank.profile[0].asOf
  const t = (v:string,e:string) => vi ? v : e
  const lines: string[] = []
  switch (report) {
    case 'cash':
      for (const b of bank.balances!) {
        const gap = cashGap(b)
        if (gap !== 0) lines.push([b.code,b.terminal,b.date,gap === null ? t('Thiếu kiểm đếm','Missing count') : 'Δ '+money(gap)].join(' · '))
      }
      break
    case 'forecast':
      for (const m of bank.terminals!) {
        const rows = bank.balances!.filter(b => b.terminal === m.code && days(b.date,date) >= 0 && days(b.date,date) < 3)
          .sort((a,b) => a.date.localeCompare(b.date))
        if (rows.length !== 3 || new Set(rows.map(b=>b.date)).size !== 3 ||
            rows.some((b,i) => cashGap(b) !== 0 || (i>0 && rows[i-1].counted !== b.opening))) {
          lines.push(m.code + t(' · Cần xác minh số dư',' · Verify balances'))
          continue
        }
        const demand = Math.ceil(2 * rows.reduce((sum,r)=>sum+r.dispensed,0)/3)
        const short = demand - rows[2].counted!
        if (short>0) lines.push(m.code + t(' · Dự kiến thiếu ',' · Expected shortfall ') + money(short))
      }
      break
    case 'journal':
      for (const tx of bank.journals!) {
        const problem = journalProblem(tx,vi)
        if (problem) lines.push([tx.code,tx.terminal,problem].join(' · '))
      }
      break
    case 'disputes':
      for (const ticket of bank.disputes!) {
        if (ticket.state === 'closed') continue
        const tx = bank.journals!.find(row => row.code === ticket.transaction)
        const age = weekdays(ticket.opened,date)
        const issues = [age>2 && age+t(' ngày làm việc',' business days'),
          !ticket.evidence && t('Thiếu chứng từ','Missing evidence'),
          tx ? journalProblem(tx,vi) : t('Thiếu giao dịch','Missing transaction')].filter(Boolean)
        if (issues.length) lines.push([ticket.code,ticket.transaction,ticket.owner,...issues].join(' · '))
      }
      break
    case 'deadlines': {
      const severity = (ref:string) => bank.findings!.find(f=>f.code===ref)?.severity ?? 'unknown'
      const open = bank.actions!.filter(a=>a.state!=='closed' && a.due<date)
        .sort((a,b)=>Number(severity(b.finding)==='high')-Number(severity(a.finding)==='high') || a.due.localeCompare(b.due))
      for (const a of open) lines.push([a.code,a.finding,recordLabel(severity(a.finding),vi),a.owner,
        days(a.due,date)+t(' ngày trễ',' days overdue')].join(' · '))
      break
    }
    case 'evidence':
      for (const a of bank.actions!) {
        if (!['closed','submitted'].includes(a.state)) continue
        const docs = bank.proofs!.filter(p=>p.action===a.code)
        const valid = docs.filter(p=>p.revision===a.revision && p.validTo>=date)
        if (valid.some(p=>p.reviewer && p.reviewer!==a.owner)) continue
        const reason = !docs.length ? t('Thiếu bằng chứng','Missing proof')
          : valid.length ? t('Cần kiểm tra độc lập','Independent review required')
          : docs.some(p=>p.revision===a.revision) ? t('Hết hiệu lực','Expired') : t('Sai phiên bản','Wrong revision')
        lines.push([a.code,a.finding,...docs.map(p=>p.code),reason].join(' · '))
      }
      break
    case 'access': {
      const grants = bank.grants!.filter(g=>!g.revoked)
      for (const g of grants) {
        const conflicts = grants.filter(p=>g.duty==='maker' && p.duty==='checker' && p.system===g.system &&
          p.holder===g.holder && g.validTo>=date && p.validTo>=date)
        const issues = [g.validTo<date && t('Quá hạn','Expired'),g.unit!==g.scope && t('Sai đơn vị','Unit mismatch'),
          ...conflicts.map(p=>'SoD · '+p.code)].filter(Boolean)
        if (issues.length) lines.push([g.code,g.holder,g.system,...issues].join(' · '))
      }
      break
    }
    case 'recurrence': {
      const groups = new Map<string,NonNullable<Bank['findings']>>()
      for (const f of bank.findings!) {
        const key = f.unit+' · '+f.control
        groups.set(key,[...groups.get(key) ?? [],f])
      }
      for (const [key,rows] of groups) {
        const cycles = new Set(rows.map(f=>f.cycle))
        const open = bank.actions!.some(a=>a.state!=='closed' && rows.some(r=>r.code===a.finding))
        if (cycles.size>1 && open) lines.push([key,...cycles,...rows.map(r=>r.code)].join(' · '))
      }
      break
    }
  }
  return lines
}
