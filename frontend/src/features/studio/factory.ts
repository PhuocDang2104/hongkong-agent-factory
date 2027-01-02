import { buildCopy, lessonCopy, positionLabel, roomCopy } from './factoryCopy'
import { policyInput, type PolicyPlan, type Intake } from './policyBrief'
import { catalog, evaluate, policyWorkflow, modelSkill, type Choice, type Graph } from './pipeline'
import { inputKinds, inputWorkflow, needsInput } from './inputReport'
import { account } from './shared'
import { scoped } from './employee'
import { validRecipe } from './recipes'
import toolSource from './tool.html?raw'
import runtime from './tool-runtime.js?raw'
import demoTemplate from './sample.json'
import { guidePreview } from './deployment'
import { chatId, chatName, chatPrompt } from './tour/requests'
import { clean, colors, describe, issue, modules, template, type Definition } from './composer'
import { snapshot, state, type Studio, type Task } from './model'

export type Message = { role: 'You' | 'Query'; text: string; version: number; time: number }
export type Revision = {
  intent?: import('./intent').Intent
  factory?: {id:string; digest:string; phase:'TESTED'; graph:Graph; table?:import('./assistant/queryProject').TableApproval; language?:'vi'|'en'}
  policy?: PolicyPlan
  spec: Definition
  request: string
  started: number
  checkpoints: number[]
  error?: string
}
export type Kind = 'agent' | 'worker'
export type Session = { intake?: Intake; id: string; importedChat?: boolean; kind?: Kind; automatic?: boolean; skills?: Choice[]; deskSince?: number; versions: Revision[]; messages: Message[] }
export const kindOf = (session: Session) => session.kind === 'worker' ? 'worker' : 'agent'
export const lockedRules = (s: Session) => kindOf(s) === 'worker' && !s.automatic
export function routeRequest(request: string, skills: Choice[] = []) {
  const text = clean(request)
  const explicitRules = /\b(?:service worker|rules?[- ]only|deterministic|(?:no |without |khong (?:can |dung )?)(?:an? )?(?:ai|llm|model))\b/.test(text)
  const analysis = /\b(?:ai|llm|kimi|qwen|deepseek|summari[sz]\w*|analy[sz]\w*|analysis|insights?|synthesi[sz]\w*|classif\w*|intelligence|novelty|digest|brief|recommend\w*|translate|rewrite|tom tat|tong hop|phan tich|danh gia|goi y)\b/.test(text)
  const requiresModel = (s: Choice) => modelSkill(typeof s === 'string' ? s : s.base ?? 'recipe')
  const needsModel = analysis || skills.some(requiresModel)
  const kind: Kind = !explicitRules && needsModel ? 'agent' : 'worker'
  return { kind, automatic: !explicitRules, skills: explicitRules ? skills.filter(s => !requiresModel(s)) : skills }
}
export type Workspace = { sessions: Session[]; current: string; version: number }
export const storageKey = scoped('atomix.workspace.v1')
export const chatExample: Session = {
  id:chatId, deskSince:0, messages:[],
  versions:[{
    spec:{...template('requests'), title:chatName, fields:[{name:'Item',type:'text'},{name:'Quantity',type:'number'}],
      layout:'Table',csv:true,summary:false,accent:'green'},
    request:chatPrompt,started:0,checkpoints:[],
  }],
}
export const starter: Session = guidePreview ? chatExample : {
  id: 'industry-radar',
  deskSince: 0,
  versions: [
    {
      spec: { ...template('industry news'), title: 'Industry Radar' },
      request:
        'Build Industry Radar. Compare news from X, Facebook and RSS, remove duplicate and known stories, and prepare a daily brief.',
      started: 0,
      checkpoints: [],
    },
  ],
  messages: [],
}
export const newSession = (kind: Kind = 'agent'): Session => ({
  kind,
  id: crypto.randomUUID(),
  versions: [],
  messages: [],
})
export const titleOf = (s: Session) => s.versions.at(-1)?.spec.title ?? 'New agent'
export const count = 10
export const building = (v?: Revision) => !!v && v.checkpoints.length < count && !v.error
export function loadWorkspace(legacy = false): Workspace {
  const base: Workspace = { sessions: [], current: starter.id, version: 1 }
  try {
    const w = account && !legacy ? {...base, sessions:account.sessions()}
      : JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Workspace | null
    if (!w || !Array.isArray(w.sessions)) return base
    const sessions = w.sessions.filter(
      (s) =>
        s.id !== starter.id &&
        typeof s.id === 'string' &&
        Array.isArray(s.messages) &&
        Array.isArray(s.versions) &&
        s.versions.every((v) => !issue(v.spec) && Array.isArray(v.checkpoints)),
    )
    // Older builds used the two templates as example desks. Keep those tools
    // accessible without repopulating the library on every visit.
    for (const session of sessions) {
      // A stale skill entry should never prevent a user from opening the rest of their work.
      if (session.skills !== undefined) {
        session.skills = Array.isArray(session.skills)
          ? session.skills.filter(s => typeof s === 'string'
              ? Object.hasOwn(catalog, s) && !['recipe', 'context', 'operation', 'output'].includes(s)
              : validRecipe(s)).slice(0, 16)
          : []
      }
      if (session.deskSince !== undefined || !session.versions.length) continue
      if (
        session.versions.length === 1 &&
        ['Purchase requests', 'Industry news digest'].includes(titleOf(session))
      )
        continue
      session.deskSince = session.versions[0].started
    }
    const current = sessions.find((s) => s.id === w.current)
    return {
      sessions,
      current: current?.id ?? starter.id,
      version: current ? Math.min(current.versions.length, Math.max(1, w.version || 1)) : 1,
    }
  } catch {
    return base
  }
}

export function packageTool(spec: Definition, id: string, version: number) {
  if (issue(spec)) throw Error('Invalid tool')
  // Only the explicit data schema is serialized. User text is never executable.
  const { title, layout, formula, accent, search, csv, summary } = spec
  const fields = spec.fields.map(({ name, type, required }) => ({ name, type, ...(required?{required}: {}) }))
  const data = JSON.stringify({
    spec: { title, layout, formula, accent, search, csv, summary, fields },
    revision: version,
    accent: colors[accent],
    store: 'atomix.tool.' + id + '.' + version,
  })
  return toolSource
    .replace('__RUNTIME__', () => runtime)
    .replace('__DEFINITION__', () =>
      data.replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026'),
    )
}
export function download(spec: Definition, id: string, version: number) {
  const html = packageTool(spec, id, version)
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.download =
    (spec.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ai-tool') +
    '-v' +
    version +
    '.html'
  anchor.href = url
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function plan(spec: Definition, request: string, version: number) {
  return [
    ['iris', 'Capture ' + spec.title + ' requirements', request],
    ['ava', 'Confirm scope and acceptance', spec.fields.length + ' fields · ' + modules(spec)],
    ['owen', 'Map the data model', describe(spec)],
    ['atlas', 'Select reusable modules', modules(spec)],
    [
      'mia',
      'Set up the ' + spec.layout.toLowerCase() + ' layout',
      'Apply the ' + spec.accent + ' theme and responsive form.',
    ],
    ['kai', 'Assemble the record editor', 'Connect the fields, create, update and delete actions.'],
    ['nova', 'Configure data tools', modules(spec)],
    ['theo', 'Verify the tool definition', 'Read back the packaged definition and check its fields.'],
    ['zara', 'Check offline boundaries', 'Confirm network restrictions and fixed script boundaries.'],
    ['jude', 'Package version ' + version, 'Generate a standalone HTML file for ' + spec.title + '.'],
  ] as const
}

function briefChecks(v:Revision, policy:PolicyPlan, bank?:Studio['bank']) {
  const graph=policyWorkflow(policy)
  const read=()=>policyInput(bank,policy).lines
  const output=()=>evaluate(graph,read(),bank?.policies).lines
  return [
    ()=>!!v.request.trim(),
    ()=>policy.codes.length>0&&new Set(policy.codes).size===policy.codes.length,
    ()=>read().length===policy.codes.length,
    ()=>['vi','en'].includes(policy.lang),
    ()=>['brief','detail','checklist'].includes(policy.depth),
    ()=>graph.nodes.at(-1)?.data.skill==='output',
    ()=>output().length===policy.codes.length,
    ()=>output().every((line,i)=>line.startsWith(policy.codes[i]+' · ')),
    ()=>output().every(line=>line.split('\n')[1]?.trim()),
    ()=>!issue(v.spec)&&!!v.spec.summary,
  ]
}

function briefTasks(v:Revision, policy:PolicyPlan,vi:boolean) {
  const labels=vi
    ? ['Tiếp nhận yêu cầu','Chốt phạm vi','Kiểm tra quyền đọc','Chọn ngôn ngữ','Chọn mức chi tiết','Nối luồng tài liệu','Kiểm tra số chính sách','Đối chiếu mã nguồn','Kiểm tra nội dung','Hoàn tất agent']
    : ['Capture request','Confirm scope','Check access','Select language','Select depth','Connect document flow','Verify coverage','Check citations','Check content','Publish agent']
  return plan(v.spec,v.request,1).map(([agent],i)=>[agent,labels[i],i===0?v.request:policy.codes.join(', ')] as const)
}

// Each checkpoint runs a bounded check against the actual output, in assignment order.
// The page spaces checkpoints for legibility and resumes incomplete builds after reload.
export function advance(session: Session, now: number, bank?:Studio['bank']): Session {
  const n = session.versions.length
  const v = session.versions[n - 1]
  if (session.id === starter.id || !building(v)) return session
  const spec = v.spec
  const report=needsInput(session.skills)
  const html = v.policy || report ? '' : packageTool(spec, session.id, n)
  const step = v.checkpoints.length
  const tests = v.policy ? briefChecks(v,v.policy,bank) : report ? [
    ()=>!!v.request.trim(),
    ()=>!!spec.title.trim(),
    ()=>!issue(spec),
    ()=>spec.fields.length>0 && spec.fields.length<=14,
    ()=>spec.fields.every(f=>!!f.name.trim()),
    ()=>spec.layout==='Table',
    ()=>!!session.skills?.includes('tableReport'),
    ()=>inputKinds(inputWorkflow(session.skills!)).length>0,
    ()=>inputWorkflow(session.skills!).nodes.at(-1)?.data.skill==='output',
    ()=>!session.skills?.includes('hitl')||inputWorkflow(session.skills!).nodes.at(-2)?.data.skill==='hitl',
  ] : [
    () => !!spec.title.trim() && !!v.request.trim(),
    () => !issue(spec),
    () => spec.fields.every((f) => f.name.trim().length > 0),
    () => !!modules(spec),
    () => html.includes(colors[spec.accent]) && html.includes('viewport'),
    () => html.includes('id="editor"') && html.includes('Save entry'),
    () => !spec.csv || html.includes('Export CSV'),
    () =>
      JSON.stringify(JSON.parse(html.split('application/json">')[1].split('</script>')[0]).spec.fields) ===
      JSON.stringify(spec.fields.map(({ name, type }) => ({ name, type }))),
    () =>
      html.includes("default-src 'none'") &&
      html.split('</script>').length === 3 &&
      !html.includes('<script src='),
    () => html.trimEnd().endsWith('</html>'),
  ]
  let passed
  try { passed = tests[step]() } catch { passed = false }
  const next = passed
    ? { ...v, checkpoints: [...v.checkpoints, Math.max(now, v.checkpoints.at(-1) ?? v.started)] }
    : {
        ...v,
        error:
          v.policy ? (v.policy.lang==='vi'?'Không thể xác minh phạm vi. Hãy kiểm tra lại nguồn.':'Could not verify the policy scope. Review the sources.') :
          'Packaging stopped at ' + plan(spec, v.request, n)[step][1] + '. Edit the definition to try again.',
      }
  const reply =
    next.error ||
    (next.checkpoints.length === count
      ? v.policy ? (v.policy.lang==='vi'
        ? 'Agent đã sẵn sàng. Chọn **Chạy** để đọc tài liệu HTML hoặc mở lại từ **Hoạt động**.'
        : 'Your agent is ready. Select **Run** to read the HTML document or reopen it from **Activity**.')
      : report ? (/[ạ-ỹđĐ]/.test(v.request)
        ? 'Agent đã sẵn sàng. Chọn **Chạy**, nhập dữ liệu rồi kiểm tra văn bản trước khi lập báo cáo.'
        : 'Select **Run** to provide fresh input and review the text before generating your report.')
      : 'Version ' + n + ' is ready. Select Run or open Agent settings to schedule it.'
      : '')
  const messages: Message[] = reply
    ? [...session.messages, { role: 'Query', text: reply, version: n, time: now }]
    : session.messages
  return { ...session, versions: [...session.versions.slice(0, -1), next], messages }
}
export function project(data: Studio, s: Session, version: number, now: number, vi = false) {
  const demo = s.id === starter.id
  const v = s.versions[version - 1]
  const time = demo ? snapshot(data, now - data.started).time : now
  // The office service supplies the timeline. The starter lesson uses Industry Radar's brief.
  const tasks: Task[] = demo
    ? data.tasks.map(task => {
      const lesson = demoTemplate.tasks.find(t => t.agent === task.agent)
      return lessonCopy(lesson ? { ...task, title: lesson.title, detail: lesson.detail, artifact: lesson.artifact } : task, vi)
    })
    : !v
      ? []
      : (v.policy ? briefTasks(v,v.policy,vi) : vi ? buildCopy(s, v, version) : plan(v.spec, v.request, version)).map(([agent, title, detail], i) => ({
          id: 'v' + version + '-' + (i + 1),
          title,
          agent,
          detail,
          artifact: '',
          start: i === 0 ? v.started : (v.checkpoints[i - 1] ?? Infinity),
          end: v.checkpoints[i] ?? Infinity,
        }))
  const status = (t: Task) => (!demo && v?.error && state(t, time) === 'Working' ? 'Stopped' : state(t, time))
  const people = data.agents.map((a) => {
    const task = tasks.find((t) => t.agent === a.id)
    return { ...a, role: positionLabel(a.role, vi), task, state: task ? status(task) : 'Idle' }
  })
  const events = tasks
    .flatMap((task) => [
      { task, time: task.start, verb: 'started' },
      { task, time: task.end, verb: 'completed' },
    ])
    .filter((e) => e.time <= time)
    .sort((a, b) => b.time - a.time)
  const stages = data.rooms.map((r, i) => {
    const team = people.filter((p) => p.room === r.id)
    const done = team.filter((p) => p.state === 'Done').length
    const current = team.find((p) => p.state === 'Working')
    const phase = !v
      ? 'Idle'
      : current
        ? 'Working'
        : team.some((p) => p.state === 'Stopped')
          ? 'Stopped'
          : done === team.length
            ? 'Done'
            : 'Queued'
    return { ...roomCopy(r, vi), index: i, team, done, phase, current }
  })
  const done = people.filter((p) => p.state === 'Done').length
  return {
    session: s,
    version,
    revision: v,
    demo,
    time,
    people,
    stages,
    tasks,
    events,
    done,
    active: people.filter((p) => p.state === 'Working'),
    ready: !!v && (demo || done === count),
  }
}
export type Run = ReturnType<typeof project>
export type Stage = Run['stages'][number]
export type Person = Run['people'][number]
