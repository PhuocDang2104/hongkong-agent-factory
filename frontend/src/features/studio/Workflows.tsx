import { CanvasWindow } from './RankSheet'
import { platform, platforms, readRank } from './ranking'
import { Assembly } from './Assembly'
import { useCanvasActions } from './CanvasActions'
import { WorkflowGrid, WorkflowLayout, type WorkflowBack } from './WorkflowLayout'
import { CanvasStart } from './CanvasStart'
import { RunViewer } from './RunDocument'
import { InputDialog } from './InputDialog'
import { inputKinds, needsInput, type ReportTable } from './inputReport'
import type { Receipt } from './operations'
import { systemCopy } from './systemCopy'
import { builtInLabel } from './presets'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  ReactFlow,
  BaseEdge,
  getBezierPath,
  Handle,
  Position,
  MarkerType,
  applyNodeChanges,
  type NodeProps,
  type ReactFlowInstance,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import {
  Check,
  CheckCircle2, Database, FileSpreadsheet, FileText, ListChecks, ShieldCheck, Trophy,
  ChevronDown,
  MessageCircle,
  Shapes,
  Trash2,
  Workflow,
  X,
} from 'lucide-react'
import { actions, defaultWorkflow, initialRecord, type Desk } from './operations'
import { account, equal } from './shared'
import { scoped } from './employee'
import type { Operations } from './useOperations'
import type { Workshop } from './useWorkshop'
import { lockedRules, starter } from './factory'
import {
  insertChoice,
  evaluate,
  catalog,
  checkWorker,
  isSource,
  promptChange,
  UnknownGraphEdit,
  workerSteps,
  removeSkill,
  requireApproval,
  wire,
  type Block,
  type Execution,
  type Graph,
  type Choice,
} from './pipeline'

import { available, Glyph, SkillShelf } from './SkillShelf'
import { useLanguage } from './language'
import { skillName, skillSummary } from './skillCatalog'
import { channelSkill, channels, isChannel, isAi, aiOutput } from './aiSkills'
import { describeRecipe, skillRequest, validRecipe } from './recipes'

const hintsVi: Record<Block['data']['skill'], string> = {
  apify: 'Bảng mời thầu', x: 'Bài đăng mẫu', facebook: 'Bài đăng mẫu', linkedin: 'Cập nhật mẫu', rss: 'Tin mẫu',
  tableStep:'Xử lý bảng', input: 'Mỗi dòng một mục', context: 'Nhiệm vụ hiện tại', operation: 'Dữ liệu trên máy',
  extract: 'Xóa dấu thăng', parse: 'Chuẩn hóa dữ liệu', vision: 'Nhãn ảnh mẫu',
  merge: 'Gộp đầu vào', unique: 'Mỗi dòng chỉ xuất hiện một lần', filter: 'Khớp từ khóa', limit: 'Giới hạn số dòng',
  analyze: 'LLM mô phỏng', model: 'Mô hình mẫu', recipe: 'Quy tắc riêng', output: 'Kết quả workflow',
  hitl: 'Cần phê duyệt',
  imageInput:'PNG · JPEG · OCR', textInput:'Dán hoặc mở tệp', tableReport:'Bảng kèm trích dẫn',
  stt: 'Âm thanh → Văn bản', tts: 'Văn bản → Giọng nói', conversationSummary: 'STT + GenAI',
  ocr: 'Bản quét → Văn bản', informationExtraction: 'Trường dữ liệu', documentSummary: 'Bản tóm tắt',
  vnSocial: 'Chủ đề thịnh hành', sentiment: 'Nhãn cảm xúc',
  smartbotRag: 'Hỏi đáp có trích dẫn', smartbotIn: 'Nhận tin', smartbotReply: 'Xem trước phản hồi', smartbotNotify: 'Xem trước thông báo',
}

const nodeHint = (skill: Block['data']['skill'], vi: boolean) => vi ? hintsVi[skill] : catalog[skill][1]

import { ReviewBoundary, type Boundary } from './ReviewBoundary'
type DisplayBlock = Block & {data:Block['data'] & {gate?:Boundary; artifact?:string; sheet?:boolean}}
function SkillNode({ data, selected }: NodeProps<DisplayBlock>) {
  const { vi, t } = useLanguage()
  const { skill, label, text } = data
  const wide = skill === 'analyze'
  const feed=skill==='apify'?platform(text&&Object.hasOwn(platforms,text)?text:undefined):undefined
  const fixed = text === '@recordings' && skill === 'stt' ? t('Nhận dạng giọng nói', 'Speech to text')
    : (text === '@posts' || text === '@calls') && skill === 'sentiment' ? t('Phân tích cảm xúc', 'AI Sentiment')
    : (text === '@posts' || text === '@calls') && ['conversationSummary', 'documentSummary'].includes(skill)
      ? t('Tóm tắt', 'AI Summary') : undefined
  const name = fixed ?? (label ? builtInLabel(label, vi && !data.recipe) : skillName(skill, vi))
  const hint = feed ? platforms[feed] : text==='@library'?t('Kho âm thanh','Audio database')
    :text==='@calls'&&skill==='sentiment'?t('Lời thoại → Cảm xúc','Transcript → Tone')
    :text==='@verify-posts'?t('Mã và nguồn','ID and source')
    :text==='@verify-calls'?t('Mã và lời thoại','ID and transcript')
    :text==='@rubric'?t('4 tiêu chí','4 criteria'):text==='@pulse'?t('Điểm cảm xúc','Sentiment score')
    :text==='@call-rank'?t('Thang điểm 100','Score out of 100'):channelSkill(skill) ? data.channel + t(' · Xem trước', ' · Preview')
    : skill === 'filter' || skill === 'limit' || skill === 'tableStep' || (skill==='operation'&&text) ? text : nodeHint(skill, vi)
  return (
    <div className={'skill-block kind-' + skill + (selected ? ' picked' : '')}>
      {(!isSource(skill)||text==='@recordings') && <Handle type="target" id="in" position={Position.Left} />}
      {wide && <Handle type="target" id="model" position={Position.Bottom} />}
      {data.gate && <ReviewBoundary gate={data.gate} name={name}/>}
      {(text==='@verify-posts'||text==='@verify-calls')?<ShieldCheck/>:text==='@library'?<Database/>:text==='@rubric'?<ListChecks/>:
        (text==='@pulse'||text==='@call-rank')?<Trophy/>:data.sheet?<FileSpreadsheet/>:
        <Glyph skill={feed==='x'||feed==='facebook'||feed==='linkedin'?feed:skill} />}
      {data.artifact && <button className="canvas-artifact nodrag nopan" aria-haspopup="dialog">
        {data.sheet?<FileSpreadsheet/>:<FileText/>}{data.artifact} ↗
      </button>}
      <div className="skill-caption">
        <strong>{name}</strong>
        {hint && hint !== name && <small>{hint}</small>}
      </div>
      <span className="step-tick">
        <Check />
      </span>
      {skill !== 'output' && (
        <Handle type="source" id="out" position={skill === 'model' ? Position.Top : Position.Right} />
      )}
    </div>
  )
}
function rankLabel(line:string){
  const row=readRank(line)
  return row?row.name+' · '+row.score+'/100 · '+(row.type==='call'?row.summary:row.mentions.map(m=>m.summary).join(' / ')):line
}
function isBranchMode(value?:string) {
  return !!value && ['@posts','@calls','@recordings','@library','@rubric','@verify-posts','@verify-calls','@pulse','@call-rank'].includes(value)
}
const nodeTypes = { skill: SkillNode }
// Animate a second stroke. The actual connection, its arrow and the row count
// stay visible throughout playback, even on very short connections.
function WorkflowEdge(props: EdgeProps) {
  const [path, labelX, labelY] = getBezierPath(props)
  return <>
    <BaseEdge path={path} markerEnd={props.markerEnd} style={props.style}
      labelX={labelX} labelY={labelY} label={props.label}
      labelStyle={props.labelStyle} labelBgStyle={props.labelBgStyle}/>
    {props.data?.running === true && <path className="flow-signal" d={path} aria-hidden="true"/>}
  </>
}
const edgeTypes = { workflow: WorkflowEdge }
type Tab = 'Skills' | 'Inspector'
export type WorkflowDraft = { id: string; graph: Graph; undo:()=>boolean; redo:()=>boolean; apply:(next:Graph)=>void; editGraph: (prompt: string) => string | undefined }
import { SupplierEditor } from './supplier/SupplierEditor'
import { supplierId } from './supplier/types'

type Props = {
  launch: RefObject<string>
  showActivity: () => void
  visibleGraph: RefObject<WorkflowDraft | undefined>
  work: Workshop
  ops: Operations
  scope: string
  openSkills: () => void
  queryVisit: number
  back: WorkflowBack
  dismissPanel: () => void
  openQuery: () => void
  hiddenPanel: boolean
}

export function Workflows(props: Props) {
  const { t } = useLanguage()
  const { scope, ops, work, queryVisit } = props
  const desk = ops.desks.find((d) => 'desk:' + d.id === scope)
  if (desk?.id === supplierId) return <SupplierEditor {...props} />
  // Keep the original Radar draft when the demo moves to its own desk.
  const id = desk?.id === starter.id ? 'radar' : scope
  const label = desk ? t('Trình chỉnh sửa workflow', 'Workflow editor') + ' · ' + desk.title
    : t('Sơ đồ workflow của agent', 'Agent workflow canvas')
  return (
    <section className="workflow-editor" aria-label={label}>
      {desk
        ? <Editor {...props} key={desk.session.versions.at(-1)?.policy ? id + '-' + desk.version : id} identity={id} desk={desk} />
        : <CanvasStart key={work.run.session.id + ':' + queryVisit} work={work} back={props.back}
            openSkills={props.openSkills} openQuery={props.hiddenPanel ? undefined : props.openQuery} />}
    </section>
  )
}

function snapshot(graph: Graph): Graph {
  return {
    nodes: graph.nodes.map(({ id, position, data }) => ({ id, position, data, type: 'skill' })),
    edges: graph.edges.map(({ source, target }) => wire(source, target)),
  }
}

function Editor({
  launch,
  visibleGraph,
  ops,
  work,
  desk,
  identity,
  back: navigation,
  dismissPanel,
  openQuery,
  hiddenPanel,
}: Props & { desk: Desk; identity: string }) {
  const { vi, t } = useLanguage()
  const title = (node: Block) => node.data.label ? builtInLabel(node.data.label, vi && !node.data.recipe) : skillName(node.data.skill, vi)
  const record = ops.records[desk.id] ?? initialRecord(desk)
  const rulesOnly = lockedRules(desk.session)
  const skills = available(work, rulesOnly)
  const defaults = () => defaultWorkflow(desk, record)
  const key = scoped('atomix.flow.v1.' + identity)
  const flowKey = 'flow:' + desk.id
  const [loaded] = useState(() => {
    if (account) return account.read<Graph>(flowKey) ?? record.workflow ?? defaults()
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        saved &&
        Array.isArray(saved.graph.nodes) &&
        Array.isArray(saved.graph.edges) &&
        saved.graph.nodes.every((n: Block) => Object.hasOwn(catalog, n.data.skill) &&
          (n.data.skill !== 'recipe' || validRecipe(n.data.recipe)))
      )
        return saved.graph as Graph
    } catch {
      /* Start from a clean template. */
    }
    return record?.workflow ?? defaults()
  })
  const [graph, set] = useState<Graph>(() => rulesOnly ? workerSteps(loaded) : loaded)
  const previousGraph = useRef(snapshot(graph))
  useLayoutEffect(() => {
    visibleGraph.current = { id: desk.id, graph:snapshot(graph), editGraph, undo:()=>history(true), redo:()=>history(false), apply(next) {
      if (beforeDrag.current || running || ops.working || record.pendingReview)
        throw Error(t('Hoàn tất thao tác hoặc lượt duyệt hiện tại trước.','Finish the current action or review first.'))
      if (rulesOnly) checkWorker(next)
      replace(next)
    } }
    return () => { visibleGraph.current = undefined }
  })
  const review = record.pendingReview
  const reviewChanged = review && review.trigger==='Canvas' && !equal(review.graph,snapshot(graph))
  const [tab, show] = useState<Tab>('Skills')
  const [panel, toggle] = useState(false)
  const [preview,view] = useState('')
  const [selected, select] = useState('')
  const [error, fail] = useState('')
  const [saved, save] = useState(true)
  const [undo, back] = useState<Graph[]>([])
  const [redo, forward] = useState<Graph[]>([])
  const [result, finish] = useState<Execution>()
  const [documentRun,showDocument]=useState<Receipt>()
  const [declined,markDeclined]=useState('')
  const [intake,setIntake]=useState<{kinds:string[];graph:Graph;version:number}>()
  const [step, advance] = useState(0)
  const [fit, requestFit] = useState(0)
  const [api, ready] = useState<ReactFlowInstance<Block, Edge>>()
  const [publishing, publish] = useState(false)
  const [edit, revision] = useState(record?.edit ?? 0)
  const stage = useRef<HTMLDivElement>(null)
  const beforeDrag = useRef<Graph | null>(null)
  const current = graph.nodes.find((n) => n.id === selected)
  // A restored review has no animation cursor. Recover the approved prefix from the saved input.
  useEffect(()=>{
    if(!review || reviewChanged){
      if(result?.waiting)finish(undefined)
      return
    }
    if(result?.waiting===review.node)return
    try {
      const restored=evaluate(review.graph,review.context,desk.bank?.policies,review.approved,review.apify,review.recordings)
      if(restored.waiting!==review.node)return
      finish(restored)
      advance(restored.order.length)
    } catch { fail(t('Không thể mở lại tác vụ.', 'Unable to restore this review.')) }
  },[review?.id,reviewChanged])
  const running = !!result && step < result.order.length
  const published = !!record?.workflow && equal(snapshot(graph), record.workflow)
  const heading = desk.title

  const open = (name: Tab) => {
    if (hiddenPanel) dismissPanel()
    show(name)
    toggle(true)
  }
  const fitted = () => requestFit((n) => n + 1)
  // Allow room for the node captions and the floating test button.
  const onFit = () => {
    if (!stage.current || !graph.nodes.length) return
    const mobile = innerWidth <= 700
    const compact = mobile && stage.current.clientHeight < innerHeight / 2
    const short = compact && stage.current.clientHeight < 245
    const bottom = compact ? 80 : Math.min(130, stage.current.clientHeight * 0.38)
    void api?.fitView({
      padding: { x: 0.15, top: short ? '35px' : '52px', bottom: `${bottom}px` },
      maxZoom: 1.25,
      minZoom: short ? 0.1 : 0.16,
    })
  }
  useEffect(() => {
    if (!api || !stage.current) return
    let frame = 0
    const resize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(onFit)
    }
    const size = new ResizeObserver(resize)
    size.observe(stage.current)
    resize()
    return () => {
      size.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [api, fit])
  useEffect(() => {
    const store = account
    if (!store) return
    return store.subscribe(keys => {
      if (keys.has('desk:'+desk.id)) revision(store.registry()[desk.id]?.edit ?? 0)
      if (!keys.has(flowKey)) return
      const next = store.read<Graph>(flowKey) ?? defaults()
      previousGraph.current = snapshot(next)
      set(next)
      save(true)
      back([])
      forward([])
      finish(undefined)
      fitted()
    })
  }, [flowKey])
  useEffect(() => {
    if (beforeDrag.current) return
    if (account) {
      const next = snapshot(graph)
      if (equal(previousGraph.current,next)) return
      previousGraph.current = next
      save(false)
      void account.write({[flowKey]:next}).then(ok => {
        if (previousGraph.current === next) save(ok)
      })
      return
    }
    try {
      localStorage.setItem(key, JSON.stringify({ graph: snapshot(graph) }))
      save(true)
    } catch {
      save(false)
    }
  }, [graph, key])
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => advance((n) => n + 1), 240)
    return () => clearTimeout(timer)
  }, [step, running])
  function replace(next: Graph, autoFit = true) {
    back((list) => [...list.slice(-49), snapshot(graph)])
    forward([])
    set(next)
    fail('')
    finish(undefined)
    if (autoFit) fitted()
  }
  function history(reverse: boolean) {
    const list = reverse ? undo : redo
    if (!list.length||beforeDrag.current||running||ops.working||review) return false
    select('')
    if(tab==='Inspector')toggle(false)
    const previous = list.at(-1)!
    if (reverse) {
      back(list.slice(0, -1))
      forward([...redo, snapshot(graph)])
    } else {
      forward(list.slice(0, -1))
      back([...undo, snapshot(graph)])
    }
    set(previous)
    fail('')
    finish(undefined)
    fitted()
    return true
  }
  function changeText(text: string) {
    changeNode({ text })
  }
  function changeNode(changes: Pick<Block['data'], 'channel' | 'text'>) {
    replace(
      {
        ...graph,
        nodes: graph.nodes.map((n) => (n.id === selected ? { ...n, data: { ...n.data, ...changes } } : n)),
      },
      false,
    )
  }
  function add(skill: Choice, position?: { x: number; y: number }) {
    try {
      if(skill==='hitl'){
        const target=graph.nodes.find(n=>n.id===selected&&n.data.skill!=='hitl')??graph.nodes.find(n=>n.data.skill==='output')
        if(target)return attachApproval(target.id)
      }
      const next = insertChoice(graph, skill, position)
      replace(next, !position)
      select(next.nodes.at(-1)!.id)
      open('Inspector')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  // The shared Query owns the conversation. Only explicit node edits belong to this draft.
  function editGraph(question: string) {
    const recipeRequest = skillRequest(question)
    if (!recipeRequest && !/^(?:(?:please|hãy)\s+)?(?:top|limit|first|tối đa|only|filter|keep only|chỉ giữ|lọc|add|thêm|remove|delete|drop|bỏ|xóa|show original text|group by topic|use brief format|hiện văn bản gốc|nhóm theo chủ đề|tóm tắt)(?:\s|$)/iu.test(question)) return
    try {
      const recipe = recipeRequest ? work.craft(question) : undefined
      const [next, text] = recipe
        ? [insertChoice(graph, recipe), 'Saved and added “' + recipe.name + '”. Run the workflow to check the output.'] as const
        : promptChange(graph, question)
      if (rulesOnly) checkWorker(next)
      replace(next)
      return text
    } catch (e) {
      if (e instanceof UnknownGraphEdit) return
      return (e as Error).message
    }
  }
  useEffect(() => {
    if (launch.current !== desk.id || !ops.ready || ops.working) return
    launch.current = ''
    void execute()
  }, [desk.id, ops.ready, ops.working, launch])
  async function execute() {
    if (!ops.ready || ops.working) return
    if (review) return view(review.node)
    if(needsInput(desk.session.skills)||needsInput(graph.nodes.map(n=>n.data.skill))){
      if(!account||!needsInput(desk.session.skills))return fail(t('Hãy tạo agent nhập liệu trong New Agent.','Build an input workflow in New Agent first.'))
      try {
        setIntake({kinds:inputKinds(graph),graph:snapshot(graph),version:desk.version})
      }catch(e){fail((e as Error).message)}
      return
    }
    await runGraph()
  }
  async function runGraph(table?:ReportTable) {
    setIntake(undefined)
    const outcome = await ops.runCanvas(desk,snapshot(graph),edit,table)
    if (!outcome) return fail(t('Chưa ghi được kết quả. Kiểm tra kết nối và chạy lại.','Could not save this run. Check your connection and run again.'))
    const output = outcome.result
    markDeclined('')
    showDocument(outcome.receipt)
    finish(output)
    if (!output) { fail(outcome.receipt.summary); return }
    fail('')
    select('')
    advance(document.querySelector('.studio.still') ? output.order.length : 0)
    toggle(false)
    view(outcome.receipt.sheet?'output':'')
  }
  async function decide(approve:boolean) {
    if (!review || ops.working) return
    const outcome=await ops.decide(desk.id,review.id,approve)
    if (!outcome) return
    const next=outcome.result
    markDeclined(approve?'':review.node)
    showDocument(outcome.records[desk.id]?.history[0])
    finish(next)
    advance(next ? next.order.indexOf(review.node)+1 : 0)
    view('')
    toggle(false)
  }
  const complete = (id: string) => !!result && result.waiting!==id && result.order.includes(id) && result.order.indexOf(id) < step
  function viewResult(id:string){
    if (review?.node === id || review?.node && wrappers.get(id)===review.node) return view(review.node)
    if(!running && result && complete(id))return view(id)
    if(tab==='Inspector'){select('');toggle(false)}
  }
  function inspectNode(id:string){
    select(id)
    open('Inspector')
  }
  function attachApproval(id:string) {
    if(review||running)return
    try {
      const next=requireApproval(graph,id)
      replace(next)
      select(next.nodes.at(-1)!.id)
      open('Inspector')
    } catch(error){fail((error as Error).message)}
  }
  // Project runtime checkpoints onto their owners without changing the persisted execution graph.
  const wrappers = new Map<string,string>()
  const hosts = new Map<string,string>()
  for (const gate of graph.nodes.filter(n=>n.data.skill==='hitl')) {
    const end=gate.id.startsWith('final-')
    const adjacent=graph.edges.filter(e=>end?e.source===gate.id:e.target===gate.id)
    if(adjacent.length!==1)continue
    const owner=end?adjacent[0].target:adjacent[0].source
    const task=graph.nodes.find(n=>n.id===owner)
    if(!task||task.data.skill==='hitl'||wrappers.has(owner))continue
    wrappers.set(owner,gate.id)
    hosts.set(gate.id,owner)
  }
  const nodes = graph.nodes.filter(n=>!hosts.has(n.id)).map((n) => {
    const gate=wrappers.get(n.id)
    const held=!!gate&&gate===review?.node
    const revise=gate===declined&&!held&&!result
    const badge:Boundary|undefined=gate?{
      label:revise?t('Sửa lại','Revise'):held?t('Duyệt','Review'):complete(gate)?t('Đã duyệt','Approved'):'HITL',
      status:revise?'declined':held?'waiting':complete(gate)?'approved':'locked',
      open:()=>{
        if(!revise)return viewResult(gate)
        markDeclined('')
        select(n.id)
        toggle(false)
        openQuery()
      },
      disabled:!!ops.working,blocked:reviewChanged||review?.version!==desk.version,
      decide:held?(allow)=>void decide(allow):undefined,
    }:undefined
    const active = result?.order[step] === n.id
    // Saved drafts have no renderer metadata. Preserve React Flow handle bounds
    // across rehydration, undo and execution without saving them in the graph.
    const {skill} = n.data
    const size = skill === 'hitl' ? 48 : skill === 'model' ? 74 : 82
    return {
      ...n,
      position:skill==='hitl' ? {x:n.position.x+17,y:n.position.y+17}:n.position,
      measured: n.measured ?? {width:skill === 'analyze' ? 185 : size, height:size},
      data:{...n.data,gate:badge,sheet:skill==='output'&&!!readRank(result?.lines[0]??''),
        artifact:skill==='output'&&result&&!running&&!result.waiting?
          (readRank(result.lines[0])||documentRun?.table||documentRun?.sheet?t('Bảng','Sheet'):t('Tài liệu','Document'))+' · '+result.lines.length:undefined},
      selected: n.id === selected || (gate!==undefined&&gate===selected),
      className: held || review?.node===n.id ? 'step-review' : active ? 'step-active' : complete(gate??n.id)&&complete(n.id) ? 'step-done' : '',
      ariaLabel: title(n),
    }
  })
  const edges = graph.edges.filter(e=>(hosts.get(e.source)??e.source)!==(hosts.get(e.target)??e.target)).map((edge) => {
    const model = graph.nodes.some((n) => n.id === edge.source && n.data.skill === 'model')
    const waiting = review?.node===edge.source
    const color = waiting ? '#bc862a' : complete(edge.source) ? '#10a27a' : '#93a3b9'
    return {
      ...edge,
      source:hosts.get(edge.source)??edge.source,
      target:hosts.get(edge.target)??edge.target,
      sourceHandle: 'out',
      targetHandle: model ? 'model' : 'in',
      type: 'workflow',
      data: { running: running && complete(edge.source) && !complete(edge.target) },
      style: { stroke: color, strokeWidth: 1.85, strokeDasharray: model || waiting ? '5 5' : undefined },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      label: complete(edge.source) ? String(result!.values[edge.source].length) : undefined,
      labelStyle: { fill: '#008861', fontWeight: 650, fontSize: 12 },
      labelBgStyle: { fill: '#ecfdf5' },
    }
  })
  const blocked=!!review||running||!!ops.working||publishing
  const canRemove=!!current
  function remove(id:string){
    if(blocked)return
    try{
      replace(removeSkill(graph,id))
      select('')
      toggle(false)
    }catch(error){fail((error as Error).message)}
  }
  const travel={
    undo:!blocked&&undo.length?()=>history(true):undefined,
    redo:!blocked&&redo.length?()=>history(false):undefined
  }
  const context=useCanvasActions(stage,{
    ...travel,fit:onFit,add:blocked?undefined:()=>open('Skills'),
    restore:blocked?undefined:()=>replace(defaults()),
    remove:!blocked&&panel&&tab==='Inspector'&&canRemove?()=>remove(selected):undefined,
    disconnect:id=>{
      if(!blocked&&graph.edges.some(e=>e.id===id))replace({...graph,edges:graph.edges.filter(e=>e.id!==id)},false)
    },
    clear:()=>{select('');if(tab==='Inspector')toggle(false)}
  })
  const apply = (
    <button className="apply-draft" type="button"
      disabled={!ops.ready || publishing || !desk.version || running}
      title={published
        ? t('Dùng lại workflow mặc định và giữ bản nháp.', 'Use the default workflow again and keep this draft.')
        : t('Dùng bản nháp này cho các lần chạy tiếp theo.', 'Use this draft for future runs.')}
      onClick={async () => {
        publish(true)
        const ok = await ops.publish(desk, edit, published ? undefined : snapshot(graph))
        publish(false)
        if (ok) {
          revision(edit + 1)
          fail('')
        }
      }}>
      <CheckCircle2 />{published ? t('Dùng mặc định', 'Use default') : t('Áp dụng workflow', 'Apply workflow')}
    </button>
  )
  return (
    <WorkflowLayout
      toolbar={{
        back: navigation,
        status: <>
          {published || saved ? <Check /> : null}
          {published ? t('Đã áp dụng', 'Applied') : saved ? t('Đã lưu bản nháp', 'Draft saved') : t('Chưa lưu bản nháp', 'Draft not saved')}
        </>,
        ...travel,
        reset: () => { replace(defaults()); select(''); toggle(false) },
        addSkill: () => open('Skills'),
        openQuery: hiddenPanel ? undefined : () => { toggle(false); openQuery() },
      }}
      controls={{
        heading: !panel && !hiddenPanel ? heading : undefined,
        nodes: nodes.length,
        edges: edges.length,
        zoomOut: () => void api?.zoomOut(),
        zoomIn: () => void api?.zoomIn(),
        fit: onFit,
        run: !ops.ready || !!ops.working || running || !desk.version ? undefined : execute,
        runLabel: running || ops.working === desk.id ? t('Đang chạy…', 'Running…') : review ? t('Kiểm tra', 'Review task') : undefined,
      }}
      stage={{
        ref: stage,
        onDragOver: (e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        },
        onDrop: (e) => {
          e.preventDefault()
          const id = e.dataTransfer.getData('application/atomix')
          if (skills[Number(id)]==='hitl'){
            const target=(e.target as Element).closest<HTMLElement>('.react-flow__node')?.dataset.id
            if(target)return attachApproval(target)
          }
          if (/^\d+$/.test(id) && skills[Number(id)] && api)
            add(skills[Number(id)], api.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
        },
      }}
      canvas={
        <>
          {intake && equal(intake.graph,snapshot(graph)) && desk.version===intake.version &&
            <InputDialog desk={desk} kinds={intake.kinds} close={()=>setIntake(undefined)} finish={runGraph}/>}
          <Assembly request={work.assembly} desk={desk.id} version={desk.version} links={edges} stage={stage}/>
          <ReactFlow<Block, Edge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onInit={ready}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.25 }}
            minZoom={0.16}
            maxZoom={2.3}
            deleteKeyCode={null}
            nodesConnectable={!blocked}
            nodesDraggable={!blocked}
            elementsSelectable={false}
            zoomOnDoubleClick={false}
            onNodesChange={(changes) =>
              set((old) => ({ ...old, nodes: applyNodeChanges(changes.map(change=>
                change.type==='position' && change.position && old.nodes.some(n=>n.id===change.id && n.data.skill==='hitl')
                  ? {...change,position:{x:change.position.x-17,y:change.position.y-17}} : change
              ), old.nodes) }))
            }
            onNodeDragStart={() => {
              beforeDrag.current = snapshot(graph)
            }}
            onNodeDragStop={(_, node) => {
              if (beforeDrag.current) {
                back([...undo.slice(-49), beforeDrag.current])
                forward([])
              }
              beforeDrag.current = null
              set((old) => ({
                ...old,
                nodes: old.nodes.map((n) => (n.id === node.id ? { ...n, position: node.data.skill==='hitl'?
                  {x:node.position.x-17,y:node.position.y-17}:node.position } : n)),
              }))
            }}
            onNodeClick={(_,node)=>viewResult(node.id)}
            onPaneClick={()=>{if(tab==='Inspector'){select('');toggle(false)}}}
            onPaneContextMenu={context.show}
            onNodeContextMenu={(event,node)=>{
              event.preventDefault()
              const badge=(event.target as Element).closest('.task-approval')
              inspectNode(badge ? wrappers.get(node.id)??node.id : node.id)
            }}
            onMoveStart={event=>{if(event)context.close()}}
            onEdgeClick={()=>{if(tab==='Inspector'){select('');toggle(false)}}}
            onEdgeContextMenu={(event,edge)=>{
              event.preventDefault()
              if(!blocked)context.show(event,edge.id)
            }}
            onConnect={({ source, target, targetHandle }) => {
              const model = graph.nodes.find((n) => n.id === source)?.data.skill === 'model'
              if (model !== (targetHandle === 'model') || source === target) {
                fail(t('Chọn đầu vào tương thích.', 'Choose a compatible input.'))
                return
              }
              const from=wrappers.get(source)??source
              const to=wrappers.get(target)?.startsWith('final-')?wrappers.get(target)!:target
              if (!graph.edges.some((e) => e.source === from && e.target === to))
                replace({ ...graph, edges: [...graph.edges, wire(from, to)] }, false)
            }}
          >
            <WorkflowGrid />
          </ReactFlow>
          {context.popup}
          {preview && review && preview===review.node &&
            <CanvasWindow title="Human-in-the-loop" close={()=>view('')}>
              <div className="hitl-review">
                <strong>{t('Chờ bạn duyệt','Awaiting your approval')}</strong>
                <span>{review.graph.edges.filter(e=>e.target===review.node)
                  .map(e=>title(review.graph.nodes.find(n=>n.id===e.source)!)).join(' + ')} · {review.rows.length}</span>
                {review.graph.nodes.find(n=>n.id===review.node)?.data.text}
                {(reviewChanged || review.version!==desk.version) && <p role="alert">
                  {t('Bản nháp đã thay đổi. Từ chối rồi chạy lại.', 'Draft changed. Decline and run again.')}
                </p>}
                <div className="flow-items">{review.rows.map((line,i)=><p key={i}>{rankLabel(line)}</p>)}</div>
                <div className="hitl-actions">
                  <button disabled={!!ops.working} onClick={()=>void decide(false)}>{t('Từ chối','Decline')}</button>
                  <button disabled={!!ops.working || reviewChanged || review.version!==desk.version} onClick={()=>void decide(true)}>
                    {t('Duyệt và tiếp tục','Approve & continue')}
                  </button>
                </div>
              </div>
            </CanvasWindow>}
          {preview && result && !running && complete(preview) && documentRun && preview!==review?.node &&
            <RunViewer desk={desk} close={()=>view('')} entry={graph.nodes.some(n=>n.id===preview&&n.data.skill==='output')?
              documentRun:{...documentRun,lines:result.values[preview],status:'COMPLETED',table:undefined,sheet:undefined}}
              stepName={graph.nodes.some(n=>n.id===preview&&n.data.skill==='output')?undefined:title(graph.nodes.find(n=>n.id===preview)!)} />}
          {result && !running && !result.waiting && !equal(snapshot(graph),defaults()) &&
            <div className="canvas-publish">{apply}</div>}
          {!panel && !hiddenPanel && nodes.length > 1 && (
            <label className="flow-jump">
              {t('Xem từng bước', 'View a step')} <ChevronDown />
              <select aria-label={t('Phóng to một bước', 'Zoom to a step')} value="" onChange={event => {
                const id = event.target.value
                if (id) void api?.fitView({ nodes: [{ id }], padding: .25, maxZoom: 1.05 })
              }}>
                <option value="" disabled>{t('Chọn bước để phóng to', 'Choose a step to zoom in')}</option>
                {nodes.map(node => <option key={node.id} value={node.id}>{node.ariaLabel}</option>)}
              </select>
            </label>
          )}
          {(error || (desk && ops.problem)) && (
            <div className="flow-error" role="alert">
              {systemCopy(error || ops.problem, vi)}
              <button
                onClick={() => {
                  fail('')
                  ops.dismiss()
                }}
              >
                <X />
              </button>
            </div>
          )}
        </>
      }
    >
        {panel && !hiddenPanel && (
          <aside className="flow-side" aria-label={t('Bảng workflow', 'Workflow panel')}>
            <div className="flow-panel-head">
              {tab === 'Skills' ? (
                <Shapes />
              ) : (
                <Workflow />
              )}
              <strong>{tab === 'Skills' ? t('Kỹ năng', 'Skills') : t('Chi tiết', 'Inspector')}</strong>
              <span className="flex" />
              <button aria-label={t('Quay lại trò chuyện', 'Return to chat')} onClick={() => { toggle(false); openQuery() }}>
                <MessageCircle />
              </button>
              <button aria-label={t('Đóng bảng workflow', 'Close workflow panel')} onClick={() => toggle(false)}>
                <X />
              </button>
            </div>
            {tab === 'Skills' ? (
              <SkillShelf work={work} rulesOnly={rulesOnly} add={add} />
            ) : (
              <div className="flow-scroll">
                {current && (
                  <>
                    <h2>
                      <Glyph skill={current.data.skill} />
                      {title(current)}
                    </h2>
                    <p>{current.data.skill==='apify' ? t('Chọn nguồn bài đăng cho bước này.', 'Select a feed for this step.')
                      : current.data.text==='@verify-posts' ? t('Đối chiếu mã và liên kết nguồn. Dừng nếu có nội dung mâu thuẫn.', 'Check post IDs and links. Stop on conflicting evidence.')
                      : current.data.text==='@verify-calls' ? t('Kiểm tra mã, định dạng và lời thoại từng cuộc gọi.', 'Verify each call ID, format and transcript.')
                      : current.data.text==='@pulse' ? t('Ghép tóm tắt và cảm xúc theo bài đăng, rồi tính điểm từng nhà cung cấp.', 'Match summaries and sentiment by post, then score each supplier.')
                      : current.data.text==='@call-rank' ? t('Cộng điểm theo bốn tiêu chí, ghép tóm tắt và cảm xúc theo mã cuộc gọi.', 'Score the four checks and match summaries and tone by call ID.')
                      : current.data.text==='@rubric' ? t('Kiểm tra việc ghi nhận, nhận trách nhiệm, hẹn giờ và xác nhận.', 'Check acknowledgement, ownership, deadline and confirmation.')
                      : current.data.text==='@library' ? t('Đọc các bản ghi thuộc tài khoản của bạn.', 'Read the recordings assigned to your account.')
                      : current.data.text==='@calls' && current.data.skill==='sentiment' ? t('Gắn nhãn cảm xúc cho từng bản chép lời.', 'Label the tone of each call transcript.')
                      : current.data.recipe ? describeRecipe(current.data.recipe, vi) : isAi(current.data.skill)
                      ? skillSummary(current.data.skill, vi) : nodeHint(current.data.skill, vi)}</p>
                    {isAi(current.data.skill) && <p>{t('Xem trước trên máy · Không tải tệp lên hay gửi tin', 'Local preview · No upload or delivery')}</p>}
                    {channelSkill(current.data.skill) && (
                      <label>{t('Kênh Messaging', 'Messaging channel')}
                        <select value={current.data.channel} onChange={e => {
                          const channel = e.target.value
                          if (isChannel(channel)) changeNode({ channel })
                        }}>{channels.map(name => <option key={name}>{name}</option>)}</select>
                      </label>
                    )}
                    {current.data.skill==='apify' && <>
                      <label>{t('Nền tảng','Platform')}
                        <select aria-label={t('Nền tảng','Platform')} disabled={blocked} value={current.data.text||'board'} onChange={e=>changeText(e.target.value)}>
                          {Object.entries(platforms).filter(([value])=>value!=='board'||!graph.nodes.some(n=>n.data.text==='@pulse')).map(([id,label])=><option key={id} value={id}>{label}</option>)}
                        </select>
                      </label>
                      <p>{t('Apify đọc bảng mời thầu và bài đăng mô phỏng trên ATOMS.','Apify reads tender notices and sample social posts on ATOMS.')}</p>
                    </>}
                    {current.data.skill === 'hitl' && <label>{t('Hướng dẫn duyệt','Review instructions')}
                      <textarea rows={3} maxLength={500} value={current.data.text ?? ''} onChange={e=>changeText(e.target.value)}/>
                    </label>}
                    {current.data.skill === 'operation' && desk && record && (
                      <div className="flow-items">
                        <h3>{builtInLabel(actions[record.settings.action], vi)}</h3>
                        <p>{desk.title}</p>
                        {record.settings.keywords && <p>{t('Từ khóa ·', 'Keywords ·')} {record.settings.keywords}</p>}
                        {(record.settings.action === 'digest' || record.settings.action === 'summary') && (
                          <p>{record.settings.source}</p>
                        )}
                      </div>
                    )}
                    {aiOutput(current.data.skill) ? (
                      <label>{t('Mẫu tin nhắn', 'Draft template')}
                        <textarea aria-label={t('Mẫu tin nháp', 'Draft template')} rows={4} maxLength={600}
                          value={current.data.text ?? ''} onChange={e => changeText(e.target.value)} />
                        <small>{t('Dùng {{text}} một lần để chèn dòng đầu vào. Để trống để dùng mẫu mặc định.',
                          'Use {{text}} once to include the incoming row. Leave blank for the default template.')}</small>
                      </label>
                    ) : current.data.skill === 'model' ? (
                      <label>
                        {t('Phản hồi mẫu', 'Demo response')}
                        <select value={current.data.text} onChange={(e) => changeText(e.target.value)}>
                          <option value="Brief">{t('Tóm tắt', 'Brief')}</option>
                          <option value="Topics">{t('Chủ đề', 'Topics')}</option>
                          <option value="Original">{t('Bản gốc', 'Original')}</option>
                        </select>
                      </label>
                    ) : (
                      !['hitl','apify'].includes(current.data.skill) && !isBranchMode(current.data.text) && current.data.text !== undefined && (
                        <label>
                          {current.data.skill === 'filter'
                            ? t('Từ khóa', 'Keywords')
                            : current.data.skill === 'limit'
                              ? t('Số mục tối đa', 'Maximum items')
                              : current.data.skill === 'analyze'
                                ? t('Tin đã đọc · Mỗi dòng một tin', 'Already known · one per line')
                                : t('Dữ liệu mẫu', 'Sample input')}
                          <textarea
                            aria-label={t('Giá trị của bước', 'Node value')}
                            rows={isSource(current.data.skill) ? 7 : 2}
                            maxLength={6000}
                            value={current.data.text}
                            onChange={(e) => changeText(e.target.value)}
                          />
                        </label>
                      )
                    )}
                    <h3>{t('Đầu vào đã kết nối', 'Connected inputs')}</h3>
                    {isSource(current.data.skill) && <p>{t('Bước lấy dữ liệu nguồn', 'Source node')}</p>}
                    {graph.edges
                      .filter((e) => e.target === selected)
                      .map((edge) => (
                        <button
                          key={edge.id}
                          className="flow-log"
                          disabled={blocked}
                          title={t('Ngắt kết nối đầu vào', 'Disconnect input')}
                          onClick={() =>
                            replace({ ...graph, edges: graph.edges.filter((e) => e.id !== edge.id) }, false)
                          }
                        >
                          {title(graph.nodes.find((n) => n.id === edge.source)!)}
                          <span className="flex" />
                          <X />
                        </button>
                      ))}
                    {result && complete(current.id) && !running && (
                      <button className="flow-upgrade" onClick={() => view(current.id)}>
                        {t('Xem đầu ra','View output')} · {result.values[current.id].length}
                      </button>
                    )}
                    {!['model','hitl'].includes(current.data.skill)&&!wrappers.has(current.id) && <button className="flow-upgrade"
                      disabled={!!review||running} onClick={()=>attachApproval(current.id)}>+ Human-in-the-loop</button>}
                    {wrappers.has(current.id)&&<button className="flow-upgrade" disabled={blocked}
                      onClick={()=>remove(wrappers.get(current.id)!)}>{t('Bỏ HITL','Remove HITL')}</button>}
                    {canRemove && (
                      <button disabled={blocked} className="flow-remove" onClick={()=>remove(current.id)}>
                        <Trash2 />
                        {current.data.skill==='hitl'?t('Bỏ HITL','Remove HITL'):t('Xóa kỹ năng', 'Remove skill')}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </aside>
        )}
    </WorkflowLayout>
  )
}
