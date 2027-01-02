import { sampleSource } from '../recorder/workspace/work'

export const examples = ['contracts', 'invoices'] as const
export type Example = typeof examples[number]
export type PracticeAgent = { task: Example; exceptionsOnly: boolean }
export type Result = {
  id: string
  name: string
  detail: string
  status: string
  needsReview: boolean
  explanation: string
  owner: string
}

export const tasks = {
  contracts: {
    name: 'Supplier Status Tracker',
    title: 'Check contracts',
    subtitle: 'Find what’s ready to sign',
    request: 'Check each contract against its latest risk review.',
    all: 'Show me the status of every contract.',
    some: 'Only show contracts that need a follow-up.',
    question: 'Both contracts are for Lotus Storage. Which one is ready to sign?',
    steps: ['Contracts', 'Check latest review', 'Status sheet'],
    hint: 'Change a risk review and run again to see how it affects the status.',
    guard: 'You decide whether to sign. This agent only reports the status.',
  },
  invoices: {
    name: 'Invoice Reconciliation',
    title: 'Compare invoices',
    subtitle: 'Spot billing differences',
    request: 'Compare each invoice with its purchase order.',
    all: 'Show the difference for every invoice.',
    some: 'Only show invoices where the amounts differ.',
    question: 'Two invoices have arrived. Do the amounts match the purchase orders?',
    steps: ['Invoices', 'Compare amounts', 'Difference report'],
    hint: 'Edit a billed amount and run again to see how the difference changes.',
    guard: 'You review the differences. This agent never makes a payment.',
  },
}

// Two synthetic Lotus Storage records from the procurement walkthrough. Both
// contracts are final and the supplier is active. Only the risk review varies.
export const contracts = [
  { id:'AR-26001', name:'Storage maintenance', days:39, cleared:false },
  { id:'AR-26009', name:'Storage expansion', days:3, cleared:true },
]
export const invoices = sampleSource.orders.slice(0, 2)
export const amount = (n:number) => n.toLocaleString('en-US')
export function describeAgent({task, exceptionsOnly}: PracticeAgent) {
  const text = tasks[task]
  return text.request + ' ' + (exceptionsOnly ? text.some : text.all)
}

// A sandbox for the guide only. Never write to the account, workflow or review APIs.
export function previewRows(task:Example, reviews:boolean[], billed:string[]):Result[] {
  if (task === 'contracts') return contracts.map((item,i) => {
    const ok = reviews[i]
    const revision = i === 0 ? 'The earlier review cleared this contract. ' : ''
    return {
      ...item, detail: item.days + ' days', needsReview:!ok,
      status: ok ? 'Ready to sign' : 'Awaiting review',
      owner: ok ? 'Procurement' : 'Risk',
      explanation: ok
        ? 'The supplier is active, the contract is final and the latest risk review is clear. Procurement can review it for signature.'
        : revision + 'The latest review is still open, so the Risk team needs to follow up.',
    }
  })
  return invoices.map((item,i) => {
    const diff = Number(billed[i]) - item.amount
    return {
      id:item.invoice, name:item.code, needsReview:diff !== 0,
      detail: (diff > 0 ? '+' : '') + amount(diff),
      status: diff ? 'Check amount' : 'Matched', owner:diff ? 'Finance' : '—',
      explanation: 'The invoice is for ' + amount(Number(billed[i])) + ' VND. ' +
        (diff ? 'That’s ' + amount(Math.abs(diff)) + ' VND ' + (diff > 0 ? 'above' : 'below') + ' the amount on ' + item.code + '.'
          : 'That matches the amount on ' + item.code + '.'),
    }
  })
}

const prefix = 'atoms.local.guide.v1.'
export function savedExamples():PracticeAgent[] {
  try {
    return examples.flatMap(task => {
      const value = localStorage.getItem(prefix + task)
      return value === 'all' || value === 'exceptions' ? [{task,exceptionsOnly:value === 'exceptions'}] : []
    })
  } catch { return [] }
}
export function keepExample({task,exceptionsOnly}:PracticeAgent) {
  try {
    localStorage.setItem(prefix + task, exceptionsOnly ? 'exceptions' : 'all')
    return true
  } catch { return false }
}
export function removeExample(task:Example) {
  try { localStorage.removeItem(prefix + task) } catch { /* Storage was disabled. */ }
}
