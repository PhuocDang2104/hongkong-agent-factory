import { block, wire, type Block, type Graph } from './pipeline'

export const procurementAgents = [
  {action:'tenders', title:'Tender Radar',
    request:'Track the approved public tender board with Apify. Extract notices, keep open bids due in seven days and summarise each with a source.'},
  {action:'calls', title:'Call Review',
    request:'Transcribe supplier support calls, remove duplicates, flag negative service incidents and prepare a follow-up list with owners.'},
]

function chain(...nodes:Block[]):Graph {
  return { nodes, edges:nodes.slice(1).map((node,i) => wire(nodes[i].id, node.id)) }
}

const transcripts = [
  'SR-118 | Network activation failed | Infrastructure | Confirm cutover by 10:00.',
  'SR-119 | Delivery was fast | Operations | Case closed.',
  'SR-120 | Slow ATM repair | Field service | Request an ETA by noon.',
  'SR-120 | Slow ATM repair | Field service | Request an ETA by noon.',
  'SR-121 | Revised statement received | Finance | Review on Friday.',
  'SR-122 | Lỗi kết nối thiết bị | IT support | Check gateway logs by 15:00.',
  'SR-123 | Access granted | Security | Ticket resolved.',
]

export function procurementWorkflow(id:string):Graph|undefined {
  if (id === 'acb-tenders') return chain(
    block('apify',0,150),
    block('informationExtraction',205,150,'VNPT Extract'),
    block('filter',410,150,'Open · 7 days','Due this week'),
    block('documentSummary',615,150,'VNPT Summary'),
    block('output',820,150,'Tender brief'),
  )
  if (id === 'acb-calls') return chain(
    block('stt',0,150,'VNPT SmartVoice',transcripts.join('\n')),
    block('unique',205,150),
    block('sentiment',410,150,'VNPT Sentiment'),
    block('filter',615,150,'Escalations','Tiêu cực'),
    block('conversationSummary',820,150,'VNPT Summary'),
    block('output',1025,150,'Follow-up queue'),
  )
}
