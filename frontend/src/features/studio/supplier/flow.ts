import { processors, type Config, type Link, type NodeId, type Processor, type Removable } from './types'

export type Block = { title: string; subtitle: string; detail: string; skill?: string }

export function supplierBlocks(config: Config, t: (vi: string, en: string) => string): Record<NodeId, Block> {
  return {
    ariba: {
      title: t('Hợp đồng Ariba', 'Ariba contracts'), subtitle: 'SAP Ariba',
      detail: t('Đọc mã hợp đồng và điều khoản trong phạm vi truy cập của bạn.', 'Read contract IDs and terms within your access scope.'),
    },
    risk: {
      title: t('Rủi ro', 'Risk platform'), subtitle: t('Thẩm định', 'Assessments'),
      detail: t('Tra cứu kết quả thẩm định, kể cả hồ sơ hết hạn hoặc thiếu dữ liệu.', 'Look up risk assessments, including expired or missing records.'),
    },
    suppliers: {
      title: t('Nhà cung cấp', 'Supplier list'), subtitle: 'RAG · Sheet',
      detail: t('Đối chiếu mã và trạng thái hoạt động của nhà cung cấp.', 'Check each supplier’s ID and current activity status.'),
    },
    mail: {
      title: t('Hộp thư', 'Mail inbox'), subtitle: t('Thư đến', 'Email threads'),
      detail: t('Đính kèm trao đổi liên quan để người phụ trách kiểm tra ngữ cảnh của hồ sơ.', 'Attach relevant email threads so reviewers can check the context of each case.'),
    },
    summary: {
      title: t('VNPT Tóm tắt', 'VNPT Summary'), subtitle: t('Tóm tắt thư', 'Email summary'),
      skill: 'Conversation Summarization',
      detail: t('Tóm tắt chuỗi thư và giữ mã hợp đồng để ghép với các nguồn khác.', 'Summarize each thread and retain the contract ID for matching.'),
    },
    extract: {
      title: 'VNPT Extract', subtitle: t('Trường dữ liệu', 'Contract fields'),
      skill: 'Information Extraction',
      detail: t('Bóc tách các trường của hợp đồng trước khi ghép hồ sơ.', 'Extract the contract fields used to match records across systems.'),
    },
    join: {
      title: t('Ghép hồ sơ', 'Match records'), subtitle: t('Theo mã', 'Join by ID'),
      detail: t('Ghép các nguồn theo mã hồ sơ và giữ liên kết về từng nguồn.', 'Combine matching records and preserve links back to each source.'),
    },
    filter: {
      title: t('Bộ lọc', 'Filter'), subtitle: t('Tối đa ' + config.limit + ' dòng', 'Up to ' + config.limit + ' rows'),
      detail: [
        t('Số ngày tối thiểu', 'Minimum days') + ' · ' + config.minDays,
        config.owner, config.activeOnly && t('Đang hoạt động', 'Active suppliers only'),
        config.readyOnly && t('Sẵn sàng ký', 'Ready to sign only'),
        t('Sắp xếp theo ', 'Sort by ') + (config.sort === 'age' ? t('thời gian chờ', 'age') : t('nhà cung cấp', 'supplier')),
      ].filter(Boolean).join(' · '),
    },
    sheet: {
      title: t('Bảng trạng thái', 'Status sheet'), subtitle: t('Có link nguồn', 'Source links'),
      detail: t('Xem tình trạng hợp đồng, rủi ro và nhà cung cấp cùng liên kết tới từng hồ sơ.', 'Review contracts, risk and supplier status with links to the original records.'),
    },
    active: {title:t('Đang hoạt động','Active only'),subtitle:t('Nhà cung cấp','Suppliers'),detail:t('Chỉ giữ nhà cung cấp còn hoạt động.','Keep active suppliers only.')},
    waiting: {title:t('Cần theo dõi','Follow up'),subtitle:t('Hồ sơ chờ','Pending cases'),detail:t('Chỉ giữ hồ sơ chưa sẵn sàng ký.','Keep contracts that are not ready to sign.')},
    oldest: {title:t('Chờ lâu nhất','Oldest first'),subtitle:t('Số ngày giảm dần','Days ↓'),detail:t('Sắp xếp giảm dần theo số ngày chờ.','Sort by waiting days, longest first.')},
    byName: {title:t('Xếp theo tên','Sort A–Z'),subtitle:t('Nhà cung cấp','Supplier name'),detail:t('Sắp xếp theo tên nhà cung cấp.','Sort rows by supplier name.')},
    dedupe: {title:t('Xóa trùng','Deduplicate'),subtitle:t('Mã hợp đồng','Contract ID'),detail:t('Giữ một dòng cho mỗi mã hợp đồng.','Keep one row per contract ID.')},
    top3: {title:t('Ba dòng đầu','Top 3'),subtitle:t('Giới hạn','Limit rows'),detail:t('Giữ ba hồ sơ đầu theo thứ tự hiện tại.','Keep the first three rows in the current order.')},
    gmail: {
      title: t('Nháp Gmail', 'Gmail drafts'), subtitle: t('Sau ' + config.reminderDays + ' ngày', 'After ' + config.reminderDays + ' days'),
      detail: t('Soạn thư nhắc cho mỗi hồ sơ đang chờ đủ số ngày. Bạn có thể kiểm tra từng thư trước khi duyệt.', 'Prepare one reminder per eligible waiting case. Inspect each message before approving it.'),
    },
    send: {
      title: t('Gửi', 'Send'), subtitle: t('Nội bộ', 'Internal only'),
      detail: t('Chỉ ghi nhận gửi nội bộ khi bạn bấm gửi trên thư đã duyệt.', 'Record internal delivery only when you choose Send on an approved message.'),
    },
  }
}

export const isProcessor = (id:NodeId):id is Processor => processors.some(p=>p===id)
export const rowStep = (id:NodeId) => id==='filter'||isProcessor(id)
export const sourceStep = (id:NodeId) => ['ariba','risk','suppliers','mail'].includes(id)

export function hasReview(c:Config,id:NodeId){
  if(id==='sheet')return c.reviewSheet!==false
  if(id==='gmail')return c.reviewDraft!==false
  if(id==='send')return !!c.verifySend
  return !!c.checks?.includes(id)
}

// Attached review steps are independent. Outbox consent is enforced by the API.
export function setReview(c:Config,id:NodeId,enabled:boolean):Config {
  if(hasReview(c,id)===enabled)return c
  if(id==='sheet')return {...c,reviewSheet:enabled}
  if(id==='gmail')return {...c,reviewDraft:enabled}
  if(id==='send')return {...c,verifySend:enabled}
  const rest=(c.checks??[]).filter(k=>k!==id)
  return {...c,checks:enabled?[...rest,id]:rest}
}

export function resolveChain(config:Config) {
  const expected:NodeId[]=['filter',...(config.tools??[])]
  if(!config.wires)return expected
  const order:NodeId[]=[]
  let previous:NodeId='join'
  while(order.length<expected.length){
    const next:NodeId|undefined=config.wires.find(([a])=>a===previous)?.[1]
    if(!next||order.includes(next)||!expected.includes(next))return expected
    order.push(next)
    previous=next
  }
  return order
}
export function samePaths(a:Link[],b:Link[]){
  return a.length===b.length&&a.every(([x,y])=>b.some(([i,j])=>i===x&&j===y))
}
export function validPath(config:Config){
  if(config.removed?.length)return false
  if(!config.wires)return true
  const fixed=supplierLayout(config).standard
  return samePaths(fixed,config.wires)&&samePaths(config.wires,fixed)
}
// Preserve a custom row order when a source or a mail action changes.
export function retarget(previous:Config, next:Config):Config{
  // Turning off a whole branch also resolves any partial deletions on that branch.
  if(next.removed?.length)next={...next,removed:next.removed.filter(k=>
    k==='mail'?next.mail&&next.mailSummary!==false:k==='gmail'||k==='send'?next.gmail:true)}
  if(!previous.wires || next.wires!==previous.wires || (['extract','mail','mailSummary','gmail'] as const).every(k=>previous[k]===next[k]))return next
  const base=supplierLayout(previous)
  const rowWire=([from]:Link)=>from==='join'||rowStep(from)
  const wires=[...supplierLayout({...next,wires:null}).standard.filter(l=>!rowWire(l)),...base.links.filter(rowWire)]
  return {...next,wires}
}

type Spot = { id: NodeId; order: number; position: { x: number; y: number }; pill: boolean; input: boolean; output: boolean }

// Keep source order and semantic links independent of the user's arrangement.
// A portrait board uses the same node IDs and a vertical chain with inline labels.
export function supplierLayout(config: Config, stacked = false) {
  const sources: NodeId[] = ['ariba', 'risk', 'suppliers']
  if (config.mail) sources.push('mail')
  const chain: NodeId[] = ['join', ...resolveChain(config), 'sheet']
  if (config.gmail) chain.push('gmail', 'send')
  const summarize = config.mail && config.mailSummary !== false
  const tools = config.extract || summarize
  const branch = tools ? 310 : 190
  const spots: Spot[] = sources.map((id, i) => ({
    id, order: 0, input: false, output: true, pill: false,
    position: stacked ? { x: i * 112, y: 0 } : { x: 0, y: i * 169 },
  }))
  if (config.extract) spots.push({
    id: 'extract', order: 1, input: true, output: true, pill: false,
    position: stacked ? { x: 0, y: 113 } : { x: 155, y: 0 },
  })
  if (summarize) spots.push({
    id:'summary', order:1, input:true, output:true, pill:false,
    position: stacked ? { x:336, y:113 } : { x:155, y:507 },
  })
  chain.forEach((id, i) => spots.push({
    id, order: 2 + i, input: true, output: i < chain.length - 1, pill: stacked,
    position: stacked
      ? { x: (sources.length - 1) * 56 - 78, y: (tools ? 222 : 125) + i * 90 }
      : { x: branch + i * 175, y: (sources.length - 1) * 84.5 },
  }))
  const links: [NodeId, NodeId][] = []
  if (config.extract) links.push(['ariba', 'extract'])
  if (summarize) links.push(['mail', 'summary'])
  sources.forEach(id => links.push([id === 'ariba' && config.extract ? 'extract' :
    id === 'mail' && summarize ? 'summary' : id, 'join']))
  chain.slice(1).forEach((id, i) => links.push([chain[i], id]))
  const missing=new Set<NodeId>(config.removed)
  const remaining=spots.filter(n=>!missing.has(n.id))
  const present=new Set(remaining.map(n=>n.id))
  const visible=([a,b]:Link)=>present.has(a)&&present.has(b)
  return {spots:remaining,standard:links.filter(visible),links:(config.wires??links).filter(visible)}
}

// A missing node is an editable draft, never an instruction to read a missing
// source or bypass a join. Keep the rest of each branch independently editable.
export function deleteTrackerNode(c:Config,id:NodeId):Config {
  const {links}=supplierLayout(c)
  const checks=c.checks?.filter(k=>k!==id)
  const next:Config={...c,checks}
  if(isProcessor(id)){
    const before=links.find(([,b])=>b===id)?.[0]
    const after=links.find(([a])=>a===id)?.[1]
    const wires=links.filter(([a,b])=>a!==id&&b!==id)
    if(before&&after)wires.push([before,after])
    return {...next,wires,tools:c.tools?.filter(k=>k!==id)}
  }
  const missing=new Set(c.removed)
  if(id==='extract')next.extract=false
  else if(id==='summary')next.mailSummary=false
  else missing.add(id)
  if(missing.has('mail')&&next.mailSummary===false){
    missing.delete('mail')
    next.mail=false
  }
  if(missing.has('gmail')&&missing.has('send')){
    missing.delete('gmail')
    missing.delete('send')
    next.gmail=false
  }
  next.removed=[...missing]
  next.tools=resolveChain(c).filter(isProcessor)
  next.wires=links.filter(([a,b])=>a!==id&&b!==id)
  if(id==='summary'||id==='extract'){
    const source=id==='summary'?'mail':'ariba'
    if(links.some(([a,b])=>a===source&&b===id)&&links.some(([a,b])=>a===id&&b==='join'))
      next.wires.push([source,'join'])
  }
  return next
}

// Restore only the missing node and its incident edges. Do not silently
// repair unrelated connections a user disconnected on purpose.
export function restoreTrackerNode(c:Config,id:Removable):Config {
  const next={...c,removed:c.removed?.filter(k=>k!==id)}
  const others=supplierLayout(c).links
  const incoming=supplierLayout(next).standard.filter(([a,b])=>a===id||b===id)
  return {...next,wires:[...others,...incoming]}
}
