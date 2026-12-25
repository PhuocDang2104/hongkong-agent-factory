// Keep these in sync with domain/projects.py. Never split the most recent turn.
export const exchanges=48
export const replyChars=48_000
const maxBytes=900_000

export function recentHistory<T>(entries:T[],limit:number){
  const encoder=new TextEncoder()
  let bytes=2
  let start=entries.length
  while(start>0&&entries.length-start<limit){
    bytes+=encoder.encode(JSON.stringify(entries[start-1])).byteLength+1
    if(bytes>maxBytes)break
    start--
  }
  return entries.slice(start)
}
