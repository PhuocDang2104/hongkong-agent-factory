import { resultLine } from './recordCopy'
import { systemCopy } from './systemCopy'
import { builtInLabel } from './presets'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { agentGuide } from './agentGuide'
import { ChatReply, showTurn } from './ChatReply'
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  MarkerType,
  applyNodeChanges,
  type NodeProps,
  type ReactFlowInstance,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  CirclePlay,
  SlidersHorizontal,
  Maximize,
  MessageCircle,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Shapes,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
  X,
} from 'lucide-react'
import { actions, defaultWorkflow, initialRecord, operationResult, type Desk } from './operations'
import { scoped } from './employee'
import type { Operations } from './useOperations'
import type { Workshop } from './useWorkshop'
import { lockedRules, starter } from './factory'
import {
  insertChoice,
  catalog,
  checkWorker,
  modelSkill,
  evaluate,
  isSource,
  promptChange,
  workerSteps,
  removeSkill,
  wire,
  type Block,
  type Execution,
  type Graph,
  type Choice,
} from './pipeline'
import { ChatLive, LiveButton } from './ChatLive'
import { WorkflowPicker } from './CanvasStart'
import './flow.css'

import { available, Glyph, SkillShelf } from './SkillShelf'
import { useLanguage } from './language'
import { skillName, skillSummary } from './skillCatalog'
import { channelSkill, channels, isChannel, isVnpt, vnptOutput } from './vnptSkills'
import { describeRecipe, skillRequest, validRecipe } from './recipes'

const hintsVi: Record<Block['data']['skill'], string> = {
  x: 'Bài đăng mẫu', facebook: 'Bài đăng mẫu', linkedin: 'Cập nhật mẫu', rss: 'Tin mẫu',
  input: 'Mỗi dòng một mục', context: 'Nhiệm vụ hiện tại', operation: 'Dữ liệu trên máy',
  extract: 'Xóa dấu thăng', parse: 'Chuẩn hóa dữ liệu', vision: 'Nhãn ảnh mẫu',
  merge: 'Gộp đầu vào', unique: 'Mỗi dòng chỉ xuất hiện một lần', filter: 'Khớp từ khóa', limit: 'Giới hạn số dòng',
  analyze: 'LLM mô phỏng', model: 'Mô hình mẫu', recipe: 'Quy tắc riêng', output: 'Kết quả workflow',
  stt: 'Âm thanh → Văn bản', tts: 'Văn bản → Giọng nói', conversationSummary: 'STT + GenAI',
  ocr: 'Bản quét → Văn bản', informationExtraction: 'Trường dữ liệu', documentSummary: 'Bản tóm tắt',
  vnSocial: 'Chủ đề thịnh hành', sentiment: 'Nhãn cảm xúc',
  smartbotIn: 'Nhận tin', smartbotReply: 'Xem trước phản hồi', smartbotNotify: 'Xem trước thông báo',
}

const nodeHint = (skill: Block['data']['skill'], vi: boolean) => vi ? hintsVi[skill] : catalog[skill][1]

function SkillNode({ data, selected }: NodeProps<Block>) {
  const { vi, t } = useLanguage()
  const { skill, label, text } = data
  const wide = skill === 'analyze'
  const name = label ? builtInLabel(label, vi && !data.recipe) : skillName(skill, vi)
  const hint = channelSkill(skill) ? data.channel + t(' · Xem trước', ' · Preview')
    : skill === 'filter' || skill === 'limit' ? text : nodeHint(skill, vi)
  return (
    <div className={'skill-block kind-' + skill + (selected ? ' picked' : '')}>
      {!isSource(skill) && <Handle type="target" id="in" position={Position.Left} />}
      {wide && <Handle type="target" id="model" position={Position.Bottom} />}
      <Glyph skill={skill} />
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
const nodeTypes = { skill: SkillNode }
type Tab = 'Assistant' | 'Skills' | 'Inspector' | 'Results' | 'Live'
type Message = { question: string; reply: string }
type Props = {
  visibleGraph: RefObject<{id:string; graph:Graph} | undefined>
  work: Workshop
  ops: Operations
  scope: string
  choose: (id: string) => void
  preview: boolean
  dismissPanel: () => void
  inspect: (id: string) => void
  editTool: () => void
  hiddenPanel: boolean
}

export function Workflows(props: Props) {
  const { scope, ops } = props
  const desk = ops.desks.find((d) => 'desk:' + d.id === scope)
  if (!desk) return null
  // Keep the original Radar draft when the demo moves to its own desk.
  const id = desk.id === starter.id ? 'radar' : scope
  return <Editor {...props} key={id} identity={id} desk={desk} />
}

function snapshot(graph: Graph): Graph {
  return {
    nodes: graph.nodes.map(({ id, position, data }) => ({ id, position, data, type: 'skill' })),
    edges: graph.edges.map(({ source, target }) => wire(source, target)),
  }
}

function Editor({
  visibleGraph,
  ops,
  work,
  desk,
  identity,
  scope,
  choose,
  preview,
  dismissPanel,
  inspect,
  editTool,
  hiddenPanel,
}: Props & { desk: Desk; identity: string }) {
  const { vi, t } = useLanguage()
  const title = (node: Block) => node.data.label ? builtInLabel(node.data.label, vi && !node.data.recipe) : skillName(node.data.skill, vi)
  const record = ops.records[desk.id] ?? initialRecord(desk)
  const rulesOnly = lockedRules(desk.session)
  const skills = available(work, rulesOnly)
  const defaults = () => defaultWorkflow(desk, record)
  const key = scoped('atomix.flow.v1.' + identity)
  const [loaded] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        saved &&
        Array.isArray(saved.graph.nodes) &&
        Array.isArray(saved.graph.edges) &&
        saved.graph.nodes.every((n: Block) => Object.hasOwn(catalog, n.data.skill) &&
          (n.data.skill !== 'recipe' || validRecipe(n.data.recipe)))
      )
        return saved as { graph: Graph; messages: Message[] }
    } catch {
      /* Start from a clean template. */
    }
    return { graph: record?.workflow ?? defaults(), messages: [] as Message[] }
  })
  const [graph, set] = useState<Graph>(() => rulesOnly ? workerSteps(loaded.graph) : loaded.graph)
  useLayoutEffect(() => {
    visibleGraph.current = { id: desk.id, graph }
    return () => { visibleGraph.current = undefined }
  }, [visibleGraph, graph, desk.id])
  const [messages, chat] = useState<Message[]>(loaded.messages)
  const [prompt, write] = useState('')
  const [tab, show] = useState<Tab>('Assistant')
  const [panel, toggle] = useState(innerWidth > 900)
  const [selected, select] = useState('')
  const [error, fail] = useState('')
  const [saved, save] = useState(true)
  const [undo, back] = useState<Graph[]>([])
  const [redo, forward] = useState<Graph[]>([])
  const [result, finish] = useState<Execution>()
  const [step, advance] = useState(0)
  const [fit, requestFit] = useState(0)
  const [api, ready] = useState<ReactFlowInstance<Block, Edge>>()
  const [publishing, publish] = useState(false)
  const [edit, revision] = useState(record?.edit ?? 0)
  const stage = useRef<HTMLDivElement>(null)
  const beforeDrag = useRef<Graph | null>(null)
  const thread = useRef<HTMLDivElement>(null)
  const current = graph.nodes.find((n) => n.id === selected)
  const running = !!result && step < result.order.length
  const published = !!record?.workflow && JSON.stringify(snapshot(graph)) === JSON.stringify(record.workflow)
  const heading = desk.title
  const count = graph.nodes.length
  const open = (name: Tab) => {
    if (hiddenPanel) dismissPanel()
    show(name)
    toggle(true)
  }
  const fitted = () => requestFit((n) => n + 1)
  // React Flow measures the blocks, but the captions and the floating camera
  // extend beyond those bounds. Keep them clear when fitting a new graph.
  const onFit = () => {
    if (!stage.current) return
    const mobile = innerWidth <= 700
    const compact = mobile && stage.current.clientHeight < innerHeight / 2
    const reserved = !preview
      ? compact
        ? 28
        : 130
      : mobile
        ? compact
          ? 28
          : 165
        : Math.min(255, Math.max(193, innerHeight * 0.18 + 90))
    const bottom = Math.min(reserved, stage.current.clientHeight * 0.38)
    void api?.fitView({
      padding: { x: 0.15, top: compact ? '68px' : '52px', bottom: `${bottom}px` },
      maxZoom: 1.25,
      minZoom: 0.16,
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
  }, [api, fit, preview])
  useEffect(() => {
    if (beforeDrag.current) return
    try {
      localStorage.setItem(key, JSON.stringify({ graph: snapshot(graph), messages }))
      save(true)
    } catch {
      save(false)
    }
  }, [graph, messages, key])
  useEffect(() => {
    showTurn(thread.current, '.flow-exchange')
  }, [messages, tab])
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => advance((n) => n + 1), 240)
    return () => clearTimeout(timer)
  }, [step, running])
  function replace(next: Graph, autoFit = true) {
    back((list) => [...list.slice(-24), snapshot(graph)])
    forward([])
    set(next)
    fail('')
    finish(undefined)
    if (autoFit) fitted()
  }
  function history(reverse: boolean) {
    const list = reverse ? undo : redo
    if (!list.length) return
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
      const next = insertChoice(graph, skill, position)
      replace(next, !position)
      select(next.nodes.at(-1)!.id)
      open('Inspector')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  function send(question: string) {
    if (!question.trim()) return
    let reply = agentGuide(question, {desk, record, graph}, vi)
    if (!reply) {
      try {
        const recipe = skillRequest(question) ? work.craft(question) : undefined
        const [next, text] = recipe
          ? [insertChoice(graph, recipe), 'Saved and added “' + recipe.name + '”. Run the workflow to check the output.'] as const
          : promptChange(graph, question)
        if (rulesOnly) checkWorker(next)
        replace(next)
        reply = text
      } catch (e) {
        reply = (e as Error).message
      }
    }
    chat([...messages.slice(-29), { question, reply }])
    write('')
  }
  function execute() {
    try {
      const context = operationResult(desk, record).lines
      if (rulesOnly) checkWorker(graph)
      const output = evaluate(graph, context)
      fail('')
      select('')
      advance(document.querySelector('.studio.still') ? output.order.length : 0)
      finish(output)
      open('Results')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  const complete = (id: string) => !!result && result.order.indexOf(id) < step
  function inspectNode(id: string) {
    select(id)
    open('Inspector')
  }
  const filterTerms: Record<string, string[]> = {
    sourcing: ['MS-01', 'GRN'], banking: ['RSS', 'ACB'], signals: ['LLM', 'RAG'],
  }
  const terms = filterTerms[record.settings.action]
  const hints = terms ? [t('Tối đa 3 dòng', 'Limit to 3'), ...terms.map(term => t('Chỉ giữ ', 'Keep only ') + term)] :
    !graph.nodes.some(n => modelSkill(n.data.skill)) ? [t('Tối đa 3 dòng', 'Limit to 3'), t('Thêm RSS', 'Add RSS'), t('Chỉ giữ robotics', 'Keep only robotics')] :
    desk?.id === starter.id
      ? [t('Thêm LinkedIn', 'Add LinkedIn'), t('Chỉ giữ robotics', 'Keep only robotics'), t('Tối đa 3 dòng', 'Limit to 3')]
      : [t('Tối đa 3 dòng', 'Limit to 3'), t('Hiện văn bản gốc', 'Show original text'), t('Nhóm theo chủ đề', 'Group by topic')]
  const nodes = graph.nodes.map((n) => {
    const active = result?.order[step] === n.id
    return {
      ...n,
      selected: n.id === selected,
      className: active ? 'step-active' : complete(n.id) ? 'step-done' : '',
      ariaLabel: title(n),
    }
  })
  const edges = graph.edges.map((edge) => {
    const model = graph.nodes.some((n) => n.id === edge.source && n.data.skill === 'model')
    const color = complete(edge.source) ? '#10a27a' : '#93a3b9'
    return {
      ...edge,
      sourceHandle: 'out',
      targetHandle: model ? 'model' : 'in',
      animated: running && complete(edge.source) && !complete(edge.target),
      style: { stroke: color, strokeWidth: 1.85, strokeDasharray: model ? '5 5' : undefined },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      label: complete(edge.source) ? String(result!.values[edge.source].length) : undefined,
      labelStyle: { fill: '#008861', fontWeight: 650, fontSize: 12 },
      labelBgStyle: { fill: '#ecfdf5' },
    }
  })
  return (
    <section className="workflow-editor" aria-label={t('Trình chỉnh sửa workflow', 'Workflow editor')}>
      <div className="flow-bar">
        <span className="flow-logo">
          <Workflow />
        </span>
        <WorkflowPicker work={work} ops={ops} choose={choose} heading={heading} scope={scope} />
        <span className="flow-saved" role="status">
          {published || saved ? <Check /> : null}
          {published ? t('Đã áp dụng', 'Applied') : saved ? t('Đã lưu bản nháp', 'Draft saved') : t('Chưa lưu bản nháp', 'Draft not saved')}
        </span>
        <span className="flex" />
        {desk && (
          <>
            <button className="flow-action" onClick={() => inspect(desk.id)}
              title={t('Chạy agent, đặt lịch và xem lịch sử', 'Run this agent, set a schedule or view its history')}>
              <SlidersHorizontal />
              {t('Quản lý agent', 'Manage agent')}
            </button>
            <button
              className="flow-action"
              title={published
                ? t('Agent sẽ dùng lại workflow mặc định. Bạn vẫn giữ bản nháp này.', 'Use the default workflow again and keep this draft.')
                : t('Agent sẽ dùng workflow này từ lần chạy tiếp theo.', 'Use this workflow the next time the agent runs.')}
              disabled={!ops.ready || publishing || !desk.version}
              onClick={async () => {
                publish(true)
                const ok = await ops.publish(desk, edit, published ? undefined : snapshot(graph))
                publish(false)
                if (ok) {
                  revision(edit + 1)
                  fail('')
                }
              }}
            >
              {published ? t('Dùng mặc định', 'Use default') : t('Áp dụng workflow', 'Apply workflow')}
            </button>
          </>
        )}
        <button aria-label={t('Hoàn tác', 'Undo')} title={t('Hoàn tác', 'Undo')} disabled={!undo.length} onClick={() => history(true)}>
          <Undo2 />
        </button>
        <button aria-label={t('Làm lại', 'Redo')} title={t('Làm lại', 'Redo')} disabled={!redo.length} onClick={() => history(false)}>
          <Redo2 />
        </button>
        <button
          aria-label={t('Đặt lại bản nháp', 'Reset draft')}
          title={t('Đặt lại bản nháp', 'Reset draft')}
          onClick={() => {
            replace(defaults())
            select('')
            show('Assistant')
          }}
        >
          <RotateCcw />
        </button>
        <button className="flow-action" onClick={() => open('Skills')}>
          <Shapes />
          {t('Thêm kỹ năng', 'Add skill')}
        </button>
        <button
          className="flow-chat-toggle"
          title={t('Trợ lý workflow', 'Workflow assistant')}
          aria-label={t('Trợ lý workflow', 'Workflow assistant')}
          aria-pressed={panel && !hiddenPanel && tab === 'Assistant'}
          onClick={() => {
            if (panel && !hiddenPanel && tab === 'Assistant') toggle(false)
            else open('Assistant')
          }}
        >
          <MessageCircle />
        </button>
      </div>
      <div className="flow-layout">
        <div
          className="flow-stage"
          ref={stage}
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(e) => {
            e.preventDefault()
            const id = e.dataTransfer.getData('application/atomix')
            if (/^\d+$/.test(id) && skills[Number(id)] && api)
              add(skills[Number(id)], api.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
          }}
        >
          <ReactFlow<Block, Edge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={ready}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.25 }}
            minZoom={0.16}
            maxZoom={2.3}
            deleteKeyCode={null}
            nodesConnectable={!running}
            onNodesChange={(changes) =>
              set((old) => ({ ...old, nodes: applyNodeChanges(changes, old.nodes) }))
            }
            onNodeDragStart={() => {
              beforeDrag.current = snapshot(graph)
            }}
            onNodeDragStop={(_, node) => {
              if (beforeDrag.current) {
                back([...undo.slice(-24), beforeDrag.current])
                forward([])
              }
              beforeDrag.current = null
              set((old) => ({
                ...old,
                nodes: old.nodes.map((n) => (n.id === node.id ? { ...n, position: node.position } : n)),
              }))
            }}
            onNodeClick={(_, node) => inspectNode(node.id)}
            onPaneClick={() => {
              select('')
              if (tab === 'Inspector') show('Assistant')
            }}
            onEdgeDoubleClick={(_, edge) =>
              replace({ ...graph, edges: graph.edges.filter((e) => e.id !== edge.id) }, false)
            }
            onConnect={({ source, target, targetHandle }) => {
              const model = graph.nodes.find((n) => n.id === source)?.data.skill === 'model'
              if (model !== (targetHandle === 'model') || source === target) {
                fail(t('Chọn đầu vào tương thích.', 'Choose a compatible input.'))
                return
              }
              if (!graph.edges.some((e) => e.source === source && e.target === target))
                replace({ ...graph, edges: [...graph.edges, wire(source, target)] }, false)
            }}
          >
            <Background gap={22} size={1.3} color="var(--flow-dot)" />
          </ReactFlow>
          <div className="flow-hint">
            <i />
            {count} {t('bước ·', 'nodes ·')} {graph.edges.length} {t('kết nối', 'connections')}
          </div>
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
          <div className="flow-zoom">
            <button aria-label={t('Thu nhỏ workflow', 'Zoom out workflow')} onClick={() => void api?.zoomOut()}>
              <Minus />
            </button>
            <button aria-label={t('Phóng to workflow', 'Zoom in workflow')} onClick={() => void api?.zoomIn()}>
              <Plus />
            </button>
            <button aria-label={t('Xem toàn bộ workflow', 'Fit workflow')} onClick={onFit}>
              <Maximize />
            </button>
          </div>
          <button className="flow-run" onClick={execute} disabled={running || (!!desk && !desk.version)}>
            <CirclePlay />
            {running ? t('Đang chạy…', 'Running…') : t('Chạy thử', 'Test workflow')}
          </button>
        </div>
        {panel && !hiddenPanel && (
          <aside className="flow-side" aria-label={t('Bảng workflow', 'Workflow panel')}>
            <div className="flow-panel-head">
              {tab === 'Assistant' ? (
                <Sparkles />
              ) : tab === 'Skills' ? (
                <Shapes />
              ) : tab === 'Results' ? (
                <CheckCircle2 />
              ) : (
                <Workflow />
              )}
              <strong>{tab === 'Assistant' || tab === 'Live' ? t('Trợ lý workflow', 'Workflow assistant')
                : tab === 'Skills' ? t('Kỹ năng', 'Skills') : tab === 'Inspector' ? t('Chi tiết', 'Inspector') : t('Kết quả', 'Results')}</strong>
              <span className="flex" />
              {tab !== 'Assistant' && (
                <button aria-label={t('Quay lại trò chuyện', 'Return to chat')} onClick={() => open('Assistant')}>
                  <MessageCircle />
                </button>
              )}
              <button aria-label={t('Đóng bảng workflow', 'Close workflow panel')} onClick={() => toggle(false)}>
                <X />
              </button>
            </div>
            {tab === 'Live' ? (
              <ChatLive name={heading ?? t('Trợ lý workflow', 'Workflow assistant')} limit={420}
                receipt={messages.at(-1)} reply={messages.length ? systemCopy(messages.at(-1)!.reply, vi) : undefined}
                send={send} close={() => open('Assistant')} />
            ) : tab === 'Assistant' ? (
              <>
                <div className="flow-scroll" ref={thread}>
                  <div className="assistant-intro">
                    <span>
                      <Bot />
                    </span>
                    <h2>{heading}</h2>
                    <p>
                      {published
                        ? t('Agent sẽ dùng workflow này khi bạn chạy ngay hoặc đặt lịch.',
                          'The agent uses this workflow for manual and scheduled runs.')
                        : t('Chọn “Chạy thử” để xem kết quả. Chọn “Áp dụng workflow” để dùng bản này cho các lần chạy sau.',
                          'Test this draft to preview the results. Choose “Apply workflow” to use it on the next run.')}
                    </p>
                  </div>
                  <div className="flow-disclosure">
                    {graph.nodes.some(n => modelSkill(n.data.skill)) ? t('Dữ liệu mẫu · Phản hồi mô phỏng', 'Sample data · Simulated model responses') : t('Chạy trên máy với dữ liệu mẫu', 'Local run with sample data')}
                  </div>
                  {!messages.length && (
                    <div className="flow-prompts">
                      <small>{t('Gợi ý', 'Suggestions')}</small>
                      <button onClick={() => send(t('Giải thích agent này', 'Explain this agent'))}>
                        <Sparkles/>{t('Giải thích agent này', 'Explain this agent')}
                      </button>
                      {hints.map((hint) => (
                        <button key={hint} onClick={() => send(hint)}>
                          <Plus />
                          {hint}
                        </button>
                      ))}
                    </div>
                  )}
                  {messages.map((message, i) => (
                    <div className="flow-exchange" key={i}>
                      <div className="flow-question">{message.question}</div>
                      <ChatReply text={systemCopy(message.reply, vi)}/>
                    </div>
                  ))}
                  {desk && (
                    <button className="flow-upgrade" onClick={editTool}>
                      {t('Sửa trong Query', 'Edit in Query')} <ChevronDown />
                    </button>
                  )}
                </div>
                <form
                  className="flow-compose"
                  onSubmit={(e) => {
                    e.preventDefault()
                    send(prompt)
                  }}
                >
                  <textarea
                    aria-label={t('Chỉnh sửa workflow', 'Edit workflow')}
                    placeholder={t('Hỏi về agent hoặc yêu cầu chỉnh sửa…', 'Ask about this agent or request a change…')}
                    value={prompt}
                    rows={2}
                    maxLength={420}
                    onChange={(e) => write(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        send(prompt)
                      }
                    }}
                  />
                  <div>
                    <LiveButton start={() => open('Live')} />
                    <button disabled={!prompt.trim()} aria-label={t('Gửi yêu cầu chỉnh sửa', 'Send workflow prompt')}>
                      <ArrowUp />
                    </button>
                  </div>
                </form>
              </>
            ) : tab === 'Skills' ? (
              <SkillShelf work={work} rulesOnly={rulesOnly} add={add} />
            ) : tab === 'Results' ? (
              <div className="flow-scroll">
                {result ? (
                  <>
                    <div className="flow-result-head">
                      <strong>{running ? t('Đang xử lý', 'Processing') : t('Đã chạy thử xong', 'Test complete')}</strong>
                      <small>
                        {step} / {result.order.length} {t('bước', 'nodes')}
                      </small>
                    </div>
                    <progress max={result.order.length} value={step} />
                    {!running && (
                      <div className="flow-items">
                        <h3>{t('Đầu ra ·', 'Output ·')} {result.lines.length}</h3>
                        {result.lines.length ? (
                          result.lines.map((line, i) => <p key={i}>{desk.bank ? resultLine(line, record.settings.action, vi) : line}</p>)
                        ) : (
                          <p>{t('Không có kết quả phù hợp.', 'No matches.')}</p>
                        )}
                      </div>
                    )}
                    <h3>{t('Nhật ký chạy', 'Execution log')}</h3>
                    {result.order.map((id, i) => {
                      const node = graph.nodes.find((n) => n.id === id)
                      return (
                        node && (
                          <button className="flow-log" key={id} onClick={() => inspectNode(id)}>
                            <Glyph skill={node.data.skill} />
                            {title(node)}
                            <span className="flex" />
                            {i < step ? (
                              <>
                                {result.values[id].length}
                                <Check />
                              </>
                            ) : i === step ? (
                              t('Đang chạy', 'Running')
                            ) : (
                              t('Đang chờ', 'Waiting')
                            )}
                          </button>
                        )
                      )
                    })}
                  </>
                ) : (
                  <p>{t('Workflow đã thay đổi. Chạy lại để cập nhật kết quả.', 'The workflow changed. Run it again to refresh the output.')}</p>
                )}
              </div>
            ) : (
              <div className="flow-scroll">
                {current && (
                  <>
                    <h2>
                      <Glyph skill={current.data.skill} />
                      {title(current)}
                    </h2>
                    <p>{current.data.recipe ? describeRecipe(current.data.recipe, vi) : isVnpt(current.data.skill)
                      ? skillSummary(current.data.skill, vi) : nodeHint(current.data.skill, vi)}</p>
                    {isVnpt(current.data.skill) && <p>{t('Xem trước trên máy · Không tải tệp lên hay gửi tin', 'Local preview · No upload or delivery')}</p>}
                    {channelSkill(current.data.skill) && (
                      <label>{t('Kênh SmartBot', 'SmartBot channel')}
                        <select value={current.data.channel} onChange={e => {
                          const channel = e.target.value
                          if (isChannel(channel)) changeNode({ channel })
                        }}>{channels.map(name => <option key={name}>{name}</option>)}</select>
                      </label>
                    )}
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
                    {vnptOutput(current.data.skill) ? (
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
                      current.data.text !== undefined && (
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
                    {result && complete(current.id) && (
                      <div className="flow-items">
                        <h3>{t('Đầu ra', 'Output')} · {result.values[current.id].length}</h3>
                        {result.values[current.id].map((line, i) => (
                          <p key={i}>{desk.bank ? resultLine(line, record.settings.action, vi) : line}</p>
                        ))}
                      </div>
                    )}
                    {result && (
                      <button className="flow-upgrade" onClick={() => open('Results')}>
                        {t('Nhật ký chạy', 'Execution log')}
                      </button>
                    )}
                    {!['context', 'operation', 'output'].includes(current.data.skill) && (
                      <button
                        className="flow-remove"
                        onClick={() => {
                          replace(removeSkill(graph, current.id))
                          select('')
                          open('Skills')
                        }}
                      >
                        <Trash2 />
                        {t('Xóa kỹ năng', 'Remove skill')}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </section>
  )
}
