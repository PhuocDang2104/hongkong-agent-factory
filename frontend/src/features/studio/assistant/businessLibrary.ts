import { clean } from '../composer'
import { block, evaluate, wire, type Graph } from '../pipeline'
import { isLibraryTool, libraryName, type Tool } from '../skillCatalog'
import { nameOf, type Localize, type Program } from '../recorder/learn/contracts'

type Approved = { id: string; name: string; source: string; inputs: string[]; output: string; purpose: string }
export type Registry = {
  business: Record<string, { description: string; runtime: 'sheet' | 'studio'; sources: string[]; requires: string[] }>
  execution: { sheet: Record<string, { id: string; usage: string }>; studio: Record<string, string> }
  sources: Record<string, Record<string, string>>
  generated?: Approved[]
}
export type Family = 'business' | 'templates' | 'approved'
type Native = Extract<Tool, string>
type Example = { program: Program } | { graph: Graph }
export type Activity = {
  id: string
  title: string
  summary: string
  prompt: string
  tools: Native[]
  operations: string[]
  source?: string
  sample?: Example
  fields?: string
}
export type Library = Record<Family, Activity[]>

function sequence(...tools: Native[]): Graph {
  const keys = [...tools, 'output' as const]
  return { nodes: keys.map((key, i) => block(key, i * 190, 0)), edges: tools.map((key,i) => wire(key, keys[i + 1])) }
}

function news(): Graph {
  return {
    nodes: [
      block('rss', 0, 0), block('parse', 190, 0), block('facebook', 0, 140), block('extract', 190, 140),
      block('merge', 380, 70), block('unique', 570, 70), block('hitl', 760, 70), block('output', 950, 70),
    ],
    edges: [
      wire('rss', 'parse'), wire('facebook', 'extract'), wire('parse', 'merge'), wire('extract', 'merge'),
      wire('merge', 'unique'), wire('unique', 'hitl'), wire('hitl', 'output'),
    ],
  }
}

// These are read-only examples, never plans for agent creation. Resolve every reference against
// the caller's registry. The same Studio keys open the normal Skills/Tools detail dialog.
function examples(t: Localize) {
  return {
    'invoice-reconciliation': {
      title: t('Đối chiếu hóa đơn', 'Reconcile invoices'),
      summary: t('So sánh hóa đơn với đơn mua hàng và tách riêng các dòng thiếu dữ liệu.',
        'Compare invoice and order totals and flag incomplete rows separately.'),
      prompt: t('Tạo agent đối chiếu hóa đơn với đơn mua hàng khi tôi bấm Chạy. Dùng bảng đơn hàng mẫu trong ATOMS. Với dòng đủ hai tổng tiền, lấy tiền hóa đơn trừ giá trị đơn mua hàng (VND). Chỉ hiện các dòng lệch, gồm mã đơn, số hóa đơn, hai tổng tiền và chênh lệch. Báo riêng dòng thiếu một trong hai tổng tiền, không coi giá trị thiếu là 0. Không kết nối hệ thống thật.',
        'Create a manual invoice reconciliation agent using only the ATOMS sample orders table. Separate rows missing either the invoice total (billed) or PO total (amount) for review. Zero is a valid amount. For complete rows calculate the VND difference (delta) as billed minus amount. Show only nonzero differences in Studio with these columns in order — PO code (code), invoice number (invoice), billed, amount and delta.'),
      sample: { program: { source: 'orders', steps: [
        {skill:'compute',args:['billed','-','$amount','delta']}, {skill:'filter',args:['delta','!=','0']},
        {skill:'select',args:['code','invoice','billed','amount','delta']},
      ] } },
    },
    'table-analysis': {
      title: t('Phân tích dữ liệu bảng', 'Analyze table data'),
      summary: t('Lọc, tính toán và tổng hợp số liệu theo điều kiện của bạn.',
        'Filter rows, calculate values and summarize results using your criteria.'),
      prompt: t('Tạo agent chạy thủ công trên bảng sự cố mẫu của ATOMS. Lọc các sự cố mất hơn 15 phút để xác nhận, bỏ qua dòng thiếu thời gian. Hiện mã sự cố và số phút xác nhận, xếp từ lâu nhất đến nhanh nhất. Chỉ hiển thị kết quả trong Studio.',
        'Create an agent using the ATOMS sample incidents. On manual run keep incidents that took strictly more than 15 minutes to acknowledge. Skip missing times. Show the code and minutes only, longest first. Display in Studio only.'),
      sample: { program: { source: 'incidents', steps: [
        {skill:'filter',args:['acknowledged','>','15']}, {skill:'sort',args:['acknowledged','desc']},
        {skill:'select',args:['code','acknowledged']},
      ] } },
    },
    'studio-workflow': {
      title: t('Tạo quy trình Studio', 'Build a Studio workflow'),
      summary: t('Ghép nhiều nguồn, xử lý song song và thêm bước duyệt khi cần.',
        'Combine sources, process them in parallel and add a review step.'),
      prompt: t('Tạo agent chạy thủ công. Chuẩn hóa các dòng RSS mẫu và làm sạch bài Facebook mẫu trong Studio theo hai nhánh song song. Gộp và bỏ dòng trùng. Chờ tôi duyệt trước khi hiện danh sách. Nếu từ chối thì dừng. Không gửi ra ngoài.',
        'Create a manual workflow. Parse the sample RSS stories and clean the sample Facebook posts in separate branches. Merge and deduplicate the lines. Show the list only after my approval. Stop if declined. No delivery.'),
      sample: { graph: news() },
    },
  } satisfies Record<string, Pick<Activity, 'title'|'summary'|'prompt'|'sample'>>
}

function templates(t: Localize) {
  return [
    {
      id: 'document-fields', title: t('Đọc chứng từ', 'Read document fields'),
      summary: t('Lấy mã hồ sơ, số hóa đơn và tình trạng chứng từ vận tải.', 'Find the case ID, invoice number and shipping document status.'),
      prompt: t('Tạo agent chạy thủ công, đọc chứng từ mẫu của OCR trong Studio rồi trích xuất mã hồ sơ, số hóa đơn và tình trạng chứng từ vận tải. Chỉ hiện các trường có trong mẫu. Hiện kết quả trực tiếp, không gửi đi.',
        'Build a manual agent using the OCR sample in Studio. Extract only the case ID, invoice number and transport document status present in the sample. Show the fields directly, no delivery.'),
      sample: { graph: sequence('ocr', 'informationExtraction') },
    },
    {
      id: 'conversation-notes', title: t('Tóm tắt cuộc gọi', 'Summarize a call'),
      summary: t('Chuyển giọng nói thành văn bản và rút gọn nội dung hội thoại.', 'Transcribe speech and summarize the conversation.'),
      prompt: t('Tạo agent chạy thủ công dùng hội thoại mẫu của ASR trong Studio. Chuyển giọng nói thành văn bản rồi tóm tắt hội thoại bằng AI tools. Hiển thị bản tóm tắt trực tiếp, không gửi thông báo.',
        'Create a manual agent using the ASR sample in Studio. Transcribe speech and use AI conversation summary. Display the summary directly, no notifications.'),
      sample: { graph: sequence('stt', 'conversationSummary') },
    },
    {
      id: 'social-tone', title: t('Phân loại phản hồi', 'Classify feedback'),
      summary: t('Xem sắc thái từng phản hồi từ bản tin mạng xã hội.', 'See the sentiment of each item in the social feed.'),
      prompt: t('Tạo agent chạy thủ công, đọc bản tin mẫu trên mạng xã hội. Phân tích cảm xúc từng dòng bằng AI và hiện các dòng kèm nhãn cảm xúc ngay trong Studio. Không gửi hay đăng bài.',
        'Build a manual agent that reads the sample social feed and classifies each line with AI Sentiment. Show the labeled lines directly in Studio. No messages or publishing.'),
      sample: { graph: sequence('vnSocial', 'sentiment') },
    },
  ]
}

function resolve(registry: Registry, sample: Example): Pick<Activity,'tools'|'operations'|'source'|'sample'> | undefined {
  if ('program' in sample) {
    const {source,steps} = sample.program
    const operations = steps.map(step => step.skill)
    if (!registry.sources[source] || operations.some(key => !registry.execution.sheet[key])) return
    return {source, operations, tools: [], sample}
  }
  const keys = sample.graph.nodes.map(node => node.data.skill)
  if (keys.some(key => !Object.hasOwn(registry.execution.studio,key))) return
  const tools = [...new Set(keys.filter(isLibraryTool))]
  return {tools, operations: [], sample}
}

export function businessLibrary(registry: Registry, t: Localize): Library {
  const business: Activity[] = [], workflows: Activity[] = []
  const featured = examples(t)
  for (const [id, book] of Object.entries(registry.business)) {
    const item = Object.hasOwn(featured,id) ? featured[id as keyof typeof featured] : undefined
    const resolved = item && resolve(registry,item.sample)
    if (item && resolved) business.push({id,...item,...resolved})
    else business.push({id, title:item?.title ?? id, summary:item?.summary ?? book.description,
      prompt:t('Tạo agent cho nghiệp vụ ', 'Create an agent for ')+(item?.title ?? book.description),
      tools:[], operations:[], source:book.sources?.[0]})
  }
  for (const item of templates(t)) {
    const resolved = resolve(registry,item.sample)
    if (resolved) workflows.push({...item,...resolved})
  }
  const approved = (registry.generated ?? []).map(skill => ({
    id: skill.id, title: skill.name, summary: skill.purpose, source:skill.source,
    fields: skill.inputs.join(', ')+' → '+skill.output, tools:[], operations:[],
    prompt: t('Tạo agent chạy thủ công trên bảng mẫu '+nameOf(t,skill.source)+' ('+skill.source+'). Dùng lại kỹ năng đã duyệt “'+skill.name+'” trên từng dòng. Chỉ hiện các cột '+[...skill.inputs,skill.output].join(', ')+'. Báo riêng các dòng thiếu dữ liệu đầu vào.',
      'Create a manual agent on the sample '+skill.source+' table. Reuse the approved skill “'+skill.name+'” for each row. Show only '+[...skill.inputs,skill.output].join(', ')+'. List incomplete inputs separately.'),
  }))
  return {business,templates:workflows,approved}
}

export function searchLibrary(library: Library, query: string, t: Localize): Library {
  if (!query) return library
  function matches(item: Activity) {
    return clean([item.title,item.summary,item.id,item.fields,item.source && nameOf(t,item.source),
      ...item.tools.flatMap(key => [key,libraryName(key,true),libraryName(key,false)]),
      ...item.operations.map(key => nameOf(t,key))].join(' ')).includes(query)
  }
  return {business:library.business.filter(matches),templates:library.templates.filter(matches),approved:library.approved.filter(matches)}
}

export function studioExample(graph: Graph) {
  const result = evaluate(graph)
  // Pending review only exposes the incoming rows. Never authorize a run from the library.
  return {waiting:!!result.waiting, rows:result.waiting ? result.values[result.waiting] : result.lines}
}
