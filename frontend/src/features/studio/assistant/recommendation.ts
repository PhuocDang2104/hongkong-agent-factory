import {employeeSession,scoped} from '../employee'
import {request} from '../recorder/flow'
import {browserInventory} from '../recorder/learn/browserBridge'
import {canAutomate,type Analysis,type Suggestion} from '../mirror/analysis'
import {planningRecipes} from './recipeLibrary'

// A reviewed Mirror session belongs to this tab. Never persist its prompts or evidence.
// Revalidate at chat time even when the user leaves the suggested prompt untouched.
export type Verdict='ready'|'ask'|'unverified'|'continuous'|'refused'
type Context='live'|'example'
const verified=new Map<string,{until:number;verdict:Verdict}>()
async function assess(brief:string,description:string,language:'vi'|'en',signal:AbortSignal,context:Context,fresh=false):Promise<Verdict>{
  const owner=scoped('pip')
  // Built-in previews never use local recordings or recipes. The server still
  // checks the entire draft before display. Send obtains live capabilities.
  const inventory=context==='live'?await browserInventory():undefined
  const data={brief:brief.trim(),description,language,device:inventory?.browser==='busy'?undefined:inventory?.device,
    input_reports:!!employeeSession(),...(context==='live'?planningRecipes():{})}
  const bytes=new TextEncoder().encode(JSON.stringify([owner,context,data]))
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.')
  if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
  // A failed manual recheck must not resurrect the previous answer on the next visit.
  if(fresh)verified.delete(key)
  const known=verified.get(key)
  if(known&&known.until>Date.now())return known.verdict
  const result=await request<{supported:boolean;ask?:boolean;reason?:string}>('learn/recommendation',data,signal)
  if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
  const verdict:Verdict=result.supported===true?'ready':result.ask!==true?'refused':
    result.reason==='continuous'?'continuous':result.reason==='unverified'?'unverified':
    ['details','teach','extension','skill'].includes(result.reason??'')?'ask':'refused'
  // A built-in example with unresolved details must be checked again on retry.
  if(verdict==='refused'||verdict==='unverified'||(context==='example'&&verdict==='ask'))return verdict
  if(verified.size>=32)verified.clear()
  verified.set(key,{until:Date.now()+3*60000,verdict})
  return verdict
}
// Only 'ready' offers creation. An open question may start an editable conversation instead.
export function verifyExample(brief:string,description:string,language:'vi'|'en',signal:AbortSignal,
  {context='live',fresh=false}:{context?:Context;fresh?:boolean}={}){
  return assess(brief,description,language,signal,context,fresh)
}
// Hide an offer only when it is unsafe or beyond Factory. If a detail is missing, show it and let Pip ask.
export async function checkOffers(analysis:Analysis,language:'vi'|'en',signal:AbortSignal,
  receive?:(items:Suggestion[])=>void,context:Context='live'):Promise<Analysis>{
  const accepted:Suggestion[]=[]
  const owner=scoped('pip')
  for(const item of analysis.suggestions){
    if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
    if(!canAutomate(item)){
      if(item.decision==='wait')accepted.push(item)
      continue
    }
    const description=[item.title,item.reason,item.offer,item.human].filter(Boolean).join(' ')
    const verdict=await assess(item.prompt,description,language,signal,context)
    if(verdict==='refused')continue
    accepted.push({...item,ask:verdict!=='ready',continuous:verdict==='continuous'})
    receive?.([...accepted])
  }
  return {...analysis,suggestions:accepted}
}
