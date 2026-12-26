import {employeeSession,scoped} from '../employee'
import {request} from '../recorder/flow'
import {browserInventory} from '../recorder/learn/browserBridge'
import {canAutomate,type Analysis,type Suggestion} from '../mirror/analysis'
import {planningRecipes} from './recipeLibrary'

// A reviewed Mirror session belongs to this tab. Never persist its prompts or evidence.
// Revalidate at chat time even when the user leaves the suggested prompt untouched.
const verified=new Map<string,number>()
export async function checkPrompt(brief:string,description:string,language:'vi'|'en',signal:AbortSignal){
  const owner=scoped('pip')
  const {device,browser}=await browserInventory()
  const data={brief:brief.trim(),description,language,device:browser==='busy'?undefined:device,
    input_reports:!!employeeSession(),...planningRecipes()}
  const bytes=new TextEncoder().encode(JSON.stringify([owner,data]))
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.')
  if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
  if((verified.get(key)??0)>Date.now())return true
  const result=await request<{supported:boolean}>('learn/recommendation',data,signal)
  if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
  if(result.supported!==true)return false
  if(verified.size>=32)verified.clear()
  verified.set(key,Date.now()+3*60000)
  return true
}
export async function checkOffers(analysis:Analysis,language:'vi'|'en',signal:AbortSignal,
  receive?:(items:Suggestion[])=>void):Promise<Analysis>{
  const accepted:Suggestion[]=[]
  const owner=scoped('pip')
  for(const item of analysis.suggestions){
    if(signal.aborted||owner!==scoped('pip'))throw Error('cancelled')
    if(!canAutomate(item)){
      if(item.decision==='wait')accepted.push(item)
      continue
    }
    const description=[item.title,item.reason,item.offer,item.human].filter(Boolean).join(' ')
    if(!await checkPrompt(item.prompt,description,language,signal))continue
    accepted.push(item)
    receive?.([...accepted])
  }
  return {...analysis,suggestions:accepted}
}
