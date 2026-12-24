import { reportFor, type Bank } from './bank'
import { clean, starters } from './composer'
import { cancelIntake, intakeChoices, policyRequest, policyTurn, type Intake } from './policyBrief'
import { skillRequest } from './recipes'

// Preserve explicit local commands. Everything else, including questions containing
// a template name and follow-ups during policy selection, is a conversation.
export function directCommand(prompt:string, hasSkills:boolean) {
  const text=clean(prompt.trim()).replace(/[.!]$/, '')
  if(/[?!;,\n]|\b(if|but|instead|maybe|what|why|how|before|neu|nhung|thu|khoan|chua|khong|duoc ko|truoc khi)\b/.test(text))return false
  if(!/^(?:please )?(?:create|build|make|tao|lam) /.test(text))return false
  if(skillRequest(prompt))return true
  if(policyRequest(prompt))return false
  const name=text.replace(/^(?:please )?(?:create|build|make|tao|lam) (?:(?:a|an|mot|new|agent|to|for) )*/,'')
  if(starters.some(title=>clean(title)===name))return true
  if(hasSkills && name.split(' ').length<=5 && / (tracker|register|digest|board)$/.test(name))return true
  return !!reportFor(text) && name.split(' ').length<=9 && /^(review|reconcile|check|forecast|find|kiem tra|doi soat|du bao|tim|ra soat|theo doi)\b/.test(name)
}

export const confirmBuild=(text:string)=>
  /^(?:confirm build|build it|create it|xac nhan tao agent|tao di|tao luon)[.!]?$/.test(clean(text.trim()))

export function policyAction(prompt:string,bank:Bank,prior?:Intake) {
  return prior?.kind==='policy' && (cancelIntake(prompt) || confirmBuild(prompt) ||
    intakeChoices(prior,bank.policies).includes(prompt))
}

// The offline path may ask a question, but never turns a conversation into a build.
export function disconnected(prompt:string,bank:Bank,vi:boolean,prior?:Intake) {
  if(policyRequest(prompt) && /^(?:build|create|make|tao|lam)\b/.test(clean(prompt)) && !prompt.includes('?')){
    const turn=policyTurn(prompt,bank.policies,vi,prior?.kind==='policy'?prior:undefined)
    if(!turn.plan)return turn
  }
  const examples=bank.policies.slice(0,3).map(p=>p.code+' · '+(vi?p.title:p.en)).join('\n- ')
  return {intake:prior,text:vi
    ? 'Mình chưa kết nối được với mô hình. Bạn có thể thử gửi lại. Các tài liệu đang có trong workspace gồm\n\n- '+examples
    : 'I couldn’t reach the model. Please try sending that again. Available workspace documents include\n\n- '+examples}
}
