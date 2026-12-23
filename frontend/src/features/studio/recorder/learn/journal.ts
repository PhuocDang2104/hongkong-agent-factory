import { useEffect, useState } from 'react'
import type { Program } from './contracts'

export type Episode={id:string;time:number;program:Program;times?:number[]}
export type Journal={status:'idle'|'active'|'paused'|'stopped';episodes:Episode[]}
const key='atoms.teaching.journal.v1'
const blank:Journal={status:'idle',episodes:[]}

function saved() {
  try {
    const value:Journal=JSON.parse(sessionStorage.getItem(key)??'null')
    if(value && Array.isArray(value.episodes)) {
      // A new page must never resume an activity recorder silently.
      return {...value,status:value.status==='active'?'paused' as const:value.status,episodes:value.episodes.slice(-40)}
    }
  }catch { /* This tab can still keep a session in memory. */ }
  return blank
}

export function patterns(episodes:Episode[]) {
  const groups=new Map<string,Episode[]>()
  const seen=new Set<string>()
  for(const episode of episodes) {
    if(seen.has(episode.id)||!episode.program.steps.length)continue
    seen.add(episode.id)
    // Different thresholds, source columns or calculation directions are different programs.
    const signature=JSON.stringify([episode.program.source,...episode.program.steps.map(s=>[s.skill,...s.args])])
    groups.set(signature,[...groups.get(signature)??[],episode])
  }
  return [...groups.values()].filter(list=>list.length>=2).sort((a,b)=>b.length-a.length)
}

export function remember(journal:Journal,episode:Episode):Journal {
  if(journal.status!=='active'||!episode.program.steps.length||journal.episodes.some(e=>e.id===episode.id))return journal
  return {...journal,episodes:[...journal.episodes,episode].slice(-40)}
}

export function useJournal() {
  const [journal,set]=useState<Journal>(saved)
  useEffect(()=>{
    try {
      if(journal.status==='idle')sessionStorage.removeItem(key)
      else sessionStorage.setItem(key,JSON.stringify(journal))
    }catch { /* optional local persistence */ }
  },[journal])
  const status=(status:Journal['status'])=>set(old=>({...old,status}))
  function finish(program:Program,times:number[]) {
    const episode={id:crypto.randomUUID(),time:Date.now(),program,times}
    set(old=>remember(old,episode))
  }
  return {journal,active:journal.status==='active',status,finish,clear:()=>set(blank),groups:patterns(journal.episodes)}
}
export type JournalController=ReturnType<typeof useJournal>
