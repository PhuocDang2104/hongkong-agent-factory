import { clean } from './composer'
import {maskLocal} from './supplier/privacy'

// The personal assistant is the only caller. The workflow channel skills never classify.
const routes = {
  archive: /\b(archive|workers?|activity|luu tru|nhat ky|hoat dong)\b/,
  ai: /\b(kimi|qwen|deepseek|messaging|ocr|stt|tts|asr|speech|vision|zalo|viber|telegram|facebook)\b/,
  skills: /\b(skills?|tools|ky nang|cong cu)\b/,
  summary: /\b(tom tat|summari[zs]e|summary)\b/,
  checklist: /\b(checklist|danh sach|viec can lam|to-do list)\b/,
  email: /\b(email|e-mail|soan thu|viet thu)\b/,
  plan: /\b(plan|agenda|ke hoach|lich trinh|lich hop|phan bo|sap xep)\b/,
  office: /\b(3d|tower|van phong|toa nha|office|tang)\b/,
  builder: /\b(atoms|factory|agent|query|canvas|workflow|quy trinh|tu dong hoa)\b/,
  reminder: /\b(remind|reminder|nhac|schedule|dat lich)\b/,
}
export type Intent = keyof typeof routes

export function localIntent(prompt: string): Intent | undefined {
  const command = clean(prompt.trim()).split(/[:\n]/, 1)[0]
  return (Object.keys(routes) as Intent[]).find(key => routes[key].test(command))
}

export async function classifyIntent(text: string, signal: AbortSignal): Promise<Intent | undefined> {
  try {
    const result = await fetch('/api/ai/intent', {
      method: 'POST', mode: 'same-origin', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text:maskLocal(text) }),
    })
    if (!result.ok) return
    const data = await result.json()
    if (typeof data?.intent === 'string' && Object.hasOwn(routes, data.intent) && Object.keys(data).length === 1)
      return data.intent
  } catch { /* Local routing remains available offline. */ }
}
