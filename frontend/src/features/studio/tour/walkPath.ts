import { chatName } from './requests'
export type WalkPage = 'assistant' | 'suggestions' | 'agents' | 'canvas' | 'archive' | 'settings'

// A cue with no open action points at the control on the current page first.
// The next cue opens the page and shows which tab or view is selected there.
type Cue = { target:string; label:string; hold:number; open?:WalkPage }
export const requestButton = '.tool-info[aria-label="Open workflow for '+chatName+'"]'
export const requestCard = '.agent-card '+requestButton
const assistant = '.rail [data-page="Assistant"]'
const write = '.pa-modes button:first-child'
const suggestions = '.pa-modes .pa-suggest-mode'
const library = '.rail [data-page="Agents"]'
const archive = '.rail [data-page="Archive"]'

const point = (target:string,label:string,hold=1150):Cue=>({target,label,hold})
const land = (open:WalkPage,target:string,label:string,hold=850):Cue=>({open,target,label,hold})

export function walkPath(from:WalkPage | undefined,to:WalkPage):Cue[] {
  if (from===to) return []
  if (to==='settings') return [
    point('.rail [data-page="Settings"]','Settings',1350),
    land('settings','.settings-row:has([data-open-extensions])','Chrome extensions',1250),
  ]
  if (to==='assistant' || to==='suggestions') {
    const tab = to==='assistant' ? write : suggestions
    const name = to==='assistant' ? 'Write a Prompt' : 'Proactive Suggestions'
    if (from==='assistant' || from==='suggestions')
      return [point(tab,name),land(to,tab,name,520)]
    return [point(assistant,'Assistant',from?1150:1500),land(to,tab,name)]
  }
  if (to==='agents') return [
    from==='canvas' ? point('.workflow-editor .flow-back','Back to agent list') : point(library,'Agents'),
    land('agents','.agent-dimensions button[aria-pressed="true"]','2D view'),
  ]
  if (to==='canvas') return [
    // When going back from Activity, show the way through the library again.
    ...(from==='archive' ? [point(library,'Agents')] : []),
    from==='archive' ? land('agents',requestCard,chatName,1100) : point(requestCard,chatName),
    land('canvas','.workflow-editor .flow-hint','Canvas',780),
  ]
  return [point(archive,'Archive'),land('archive','.archive-views button[aria-pressed="true"]','Activity')]
}
