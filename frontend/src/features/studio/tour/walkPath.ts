export type WalkPage = 'assistant' | 'suggestions' | 'agents' | 'canvas' | 'settings'

// A cue points to a control before opening the next page.
type Cue = {target:string;label:string;hold:number;open?:WalkPage}

export function walkPath(from:WalkPage | undefined,to:WalkPage):Cue[] {
  if (from===to || to==='canvas') return []
  if (to==='settings') return [
    {target:'.rail [data-page="Settings"]',label:'Settings',hold:820},
    {open:'settings',target:'.settings-row:has([data-open-extensions])',label:'Chrome extensions',hold:860},
  ]
  if (to==='agents') return [
    {open:'agents',target:'.agent-dimensions button[aria-pressed="true"]',label:'2D view',hold:780},
  ]
  const target=to==='assistant'?'.pa-modes button:first-child':'.pa-modes .pa-suggest-mode'
  const label=to==='assistant'?'Write a Prompt':'Proactive Suggestions'
  if (from==='assistant'||from==='suggestions'||from==='canvas') return [{open:to,target,label,hold:600}]
  return [
    {target:'.rail [data-page="Assistant"]',label:'Assistant',hold:900},
    {open:to,target,label,hold:650},
  ]
}
