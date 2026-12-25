import { block, wire, type Graph } from './pipeline'

export const procurementAgents = [
  {action:'tenders', title:'Supplier Pulse',
    request:'Collect supplier mentions from X, Facebook and LinkedIn with Apify. Summarize and score sentiment in parallel. Rank suppliers with links and flag negative mentions for verification.'},
  {action:'calls', title:'Call Review',
    request:'Review my call recordings with VNPT SmartVoice. Compare my follow-up habits, caller sentiment and conversation summaries. Rank calls and suggest a next step for each.'},
]

export function procurementWorkflow(id:string):Graph|undefined {
  if (id === 'acb-tenders') return {
    nodes:[
      block('apify',0,0,undefined,'x'),
      {...block('apify',0,165,undefined,'facebook'),id:'feed-b'},
      {...block('apify',0,330,undefined,'linkedin'),id:'feed-c'},
      block('merge',186,165,'Pool mentions'),
      block('unique',372,165,'Unique posts'),
      block('documentSummary',588,0,'VNPT Summary','@posts'),
      block('sentiment',588,330,'VNPT Sentiment','@posts'),
      {...block('merge',804,165,'Rank suppliers','@pulse'),id:'ranking'},
      block('output',1000,165,'Supplier ranking'),
    ],
    edges:[...['apify','feed-b','feed-c'].map(n=>wire(n,'merge')),wire('merge','unique'),
      ...['documentSummary','sentiment'].flatMap(n=>[wire('unique',n),wire(n,'ranking')]),
      wire('unique','ranking'),wire('ranking','output')],
  }
  if (id === 'acb-calls') return {
    nodes:[
      block('operation',0,170,'My recordings','@library'),
      block('stt',185,170,'VNPT SmartVoice','@recordings'),
      block('unique',370,170,'Unique calls'),
      block('conversationSummary',570,0,'VNPT Summary','@calls'),
      block('merge',570,170,'Coaching checks','@rubric'),
      block('sentiment',570,340,'VNPT Sentiment','@calls'),
      {...block('merge',790,170,'Score calls','@call-rank'),id:'ranking'},
      block('output',985,170,'Coaching report'),
    ],
    edges:[wire('operation','stt'),wire('stt','unique'),
      ...['conversationSummary','merge','sentiment'].flatMap(n=>[wire('unique',n),wire(n,'ranking')]),
      wire('ranking','output')],
  }
}
