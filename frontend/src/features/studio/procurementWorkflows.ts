import type { Graph } from './pipeline'
import { procurementGraphs } from './procurementGraphs'

export const procurementAgents = [
  {action:'tenders', title:'Supplier Pulse',
    request:'Collect supplier mentions from X, Facebook and LinkedIn with Apify. Deduplicate by source link. Verify sources, summarize and score sentiment in parallel. Rank suppliers with links and flag negative mentions for verification.'},
  {action:'calls', title:'Call Review',
    request:'Review my call recordings with VNPT SmartVoice. Check recording IDs and transcripts. Compare my follow-up habits, caller sentiment and conversation summaries. Rank calls and suggest a next step for each.'},
]

export function procurementWorkflow(id:string):Graph|undefined {
  if(Object.hasOwn(procurementGraphs,id))return structuredClone(procurementGraphs[id])
}
