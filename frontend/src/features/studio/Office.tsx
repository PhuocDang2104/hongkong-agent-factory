import './office.css'
import { useEffect, useLayoutEffect, useState, useRef, type ReactNode } from 'react'
import {
  Archive,
  ArrowRight,
  Box,
  Bot,
  ChevronLeft,
  ChevronRight,
  List,
  Building2,
  Home,
  Layers,
  LogOut,
  LogIn,
  Maximize,
  MessageSquare,
  Move,
  Moon,
  Plus,
  Settings,
  Shrink,
  Sun,
  Blocks,
  PanelRightOpen,
} from 'lucide-react'
import { DeskPanel, deskNumber, deskStatus } from './DeskPanel'
import { useOperations } from './useOperations'
import { Infrastructure, RackMarkers, type Utility } from './Infrastructure'
import { endDemo, signedIn } from './DemoAccount'
import { Wordmark, eventName, fullName, product, symbol, tagline } from './Brand'
import { privateWorkspace } from './deployment'
import { PersonalAssistant } from './PersonalAssistant'
import { SkillLibrary } from './SkillLibrary'
import { baySize, slots } from '@/plugins/office3d/atomix/Bays'
import { useWorkshop } from './useWorkshop'
import { RoomIcon, info, type Page } from './Workspace'
import { Sidebar, DirectoryPage, Finder, type Mode } from './Panels'
import { Workflows } from './Workflows'
import { CanvasStart } from './CanvasStart'
import { Enterprise, useEnterprise } from './enterprise'
import { EnterpriseCanvas } from './EnterpriseCanvas'
import { starter } from './factory'
import type { mount, View, Quality } from '@/plugins/office3d/atomix/Studio'
import { type Studio } from './model'
import sample from './sample.json'
import './workspace.css'
import './drawer.css'
import './shell.css'
import './operations.css'
import './agent-cards.css'
import './enterprise.css'
const standalone = import.meta.env.MODE === 'standalone'
const views = [
  ['Office', Home],
  ['Agents', Bot],
  ['Skills/Tools', Blocks],
  ['Archive', Archive],
  ['Settings', Settings],
] as const
const preference = (key: string) => {
  try {
    return localStorage.getItem('atomix.' + key)
  } catch {
    return null
  }
}
function Icon({
  name,
  children,
  click,
  pressed,
}: {
  name: string
  children: ReactNode
  click: () => void
  pressed?: boolean
}) {
  return (
    <button className="icon" title={name} aria-label={name} aria-pressed={pressed} onClick={click}>
      {children}
    </button>
  )
}
export function Office() {
  const [data, setData] = useState<Studio | undefined>(() =>
    standalone
      ? { ...sample, schema_version: 1, now: Date.now() / 1000, started: Math.floor(Date.now() / 1000) - 94 }
      : undefined,
  )
  const [connected, online] = useState(true)
  const [reload, retry] = useState(0)
  const [time, setTime] = useState(Date.now())
  const [offset, drift] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    let handle = 0
    async function sync() {
      try {
        const r = await fetch('/api/v1/office', {
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10000)]),
        })
        if (!r.ok) throw Error()
        const studio: Studio = await r.json()
        if (studio.schema_version !== 1 || !studio.rooms.length || !studio.agents.length) throw Error()
        if (!stop.signal.aborted) {
          setData(studio)
          drift(studio.now * 1000 - Date.now())
          setTime(Date.now())
          online(true)
        }
      } catch {
        if (!stop.signal.aborted) online(false)
      }
      if (!stop.signal.aborted) handle = window.setTimeout(sync, 30000)
    }
    if (!standalone) void sync()
    const tick = window.setInterval(() => setTime(Date.now()), 1000)
    return () => {
      stop.abort()
      clearInterval(tick)
      clearTimeout(handle)
    }
  }, [reload])
  if (!data)
    return (
      <main className="loading">
        <img className="atoms-mark" src={symbol} alt="" />
        <strong>{product}</strong>
        {connected ? (
          <span>Opening the office…</span>
        ) : (
          <>
            <span>Could not connect to the studio.</span>
            <button
              className="primary"
              onClick={() => {
                online(true)
                retry((n) => n + 1)
              }}
            >
              Retry
            </button>
          </>
        )}
      </main>
    )
  return <StudioView data={data} now={connected ? (time + offset) / 1000 : data.now} connected={connected} />
}

// Move the mounted scene between the office and its corner in the graph.
// Animate only the clipped frame. Resizing WebGL on every frame stalls slower devices.
function moveScene(host: HTMLElement, bounds: DOMRect, expand = false) {
  const frame = host.closest<HTMLElement>('.flow-preview')!
  const dock = frame.getBoundingClientRect()
  const large = {
    width: bounds.width + 'px',
    height: bounds.height + 'px',
    transform: `translate(${bounds.right - dock.right}px, ${bounds.bottom - dock.bottom}px)`,
    borderRadius: '0px',
  }
  const small = {
    width: dock.width + 'px',
    height: dock.height + 'px',
    transform: 'translate(0,0)',
    borderRadius: getComputedStyle(frame).borderRadius,
  }
  host.dataset.docking = 'true'
  const animation = frame.animate(expand ? [small, large] : [large, small], {
    duration: expand ? 410 : 560,
    easing: 'cubic-bezier(.28,.02,.16,1)',
    fill: expand ? 'forwards' : 'none',
  })
  const done = () => {
    delete host.dataset.docking
  }
  animation.addEventListener('finish', done, { once: true })
  animation.addEventListener('cancel', done, { once: true })
  return animation
}

function StudioView({ data, now, connected }: { data: Studio; now: number; connected: boolean }) {
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof mount> | null>(null)

  const entry = new URLSearchParams(location.search).get('view')
  const [officeView, change] = useState<View>(entry === 'agents' ? 'library' : 'building')
  const [lobby, setLobby] = useState(entry === 'lobby')
  const [page, navigate] = useState<Page>(
    entry === 'agents' ? 'Agents' : entry === 'skills' ? 'Skills/Tools' : entry === 'archive' ? 'Archive' : 'Office',
  )
  const [assistant, openAssistant] = useState(false)
  const [agentFilter, filterAgents] = useState('')
  const [skillFilter, filterSkills] = useState('')
  const startChat = () => {
    window.dispatchEvent(new Event('studio:suspend-audio'))
    openAssistant(true)
  }
  const [surface, setSurface] = useState<'office' | 'canvas' | 'docked'>(() =>
    entry === 'canvas' || page !== 'Office' ? 'canvas' : 'office',
  )
  const flat = surface !== 'office'
  const inStudio = page === 'Office' || page === 'Agents'
  const sceneVisible = inStudio && !flat
  const work = useWorkshop(data, now, entry === 'canvas')
  const { run } = work
  const ops = useOperations(work.sessions.filter((s) => s.deskSince !== undefined))
  const assigned = ops.desks.find((d) => d.id === run.session.id)
  const scope = !flat || page !== 'Office' ? '' : assigned ? 'desk:' + assigned.id : ''
  const server = useEnterprise(() => openCanvas(), () => show(''), () => directory())
  const editor = !!scope && !server.active
  const preview = editor && surface === 'docked'
  const view = preview ? 'library' : officeView
  const beforeDock = useRef<DOMRect | null>(null)
  const transition = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    if (!preview || !host.current) return
    const before = beforeDock.current
    beforeDock.current = null
    if (before) transition.current = moveScene(host.current, before)
    return () => {
      transition.current?.cancel()
      transition.current = null
    }
  }, [preview])
  const [started3d, start3d] = useState(!flat)
  const [selected, select] = useState('')
  const [utility, setUtility] = useState<Utility>('database')
  const [notice, notify] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 2800)
    return () => clearTimeout(timer)
  }, [notice])
  const [side, panel] = useState<Mode | 'Desks' | 'Services' | ''>(entry === 'canvas' ? 'Query' : '')
  const [bay, setBay] = useState(0)
  const [lastPanel, remember] = useState<Mode>('Activity')
  const [quality, setQuality] = useState<Quality>(() => (preference('quality') as Quality) || 'auto')
  const [evening, night] = useState(() => preference('theme') === 'dark')
  const [full, expand] = useState(false)
  const [motion, animate] = useState(() =>
    preference('motion') !== null
      ? preference('motion') === 'true'
      : !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [failed, fallback] = useState(false)
  const [reload, retry] = useState(0)
  const pages = Math.ceil(ops.desks.length / baySize)
  const focused = ops.desks.find((desk) =>
    editor ? scope === 'desk:' + desk.id : side === 'Desks' && desk.id === selected,
  )
  const currentBay = focused ? Math.floor(focused.index / baySize) : Math.min(pages - 1, bay)
  const desks = slots.map((_, i) => ops.desks.find(d => d.index === currentBay * baySize + i))
  const vacancy = desks.findIndex(d => !d)
  const rack = side === 'Services' && utility !== 'arrange' ? utility : ''
  const links =
    view === 'library'
      ? desks
          .map((desk) => {
            const next = desk && ops.records[desk.id]?.settings.next
            return next ? desks.findIndex((d) => d?.id === next) : -1
          })
          .join(',')
      : ''
  const activity = desks
    .flatMap((desk, index) => {
      if (!desk) return []
      const state = ops.records[desk.id]
      const recent = state?.history[0]?.at ?? 0
      return Date.now() - recent < 5000 || deskStatus(desk, state) === 'Building' ? [index] : []
    })
    .join(',')
  const agents = server.active ? run.people.map(a => ({...a,state:server.activity(a.id)})) : run.people
  const active = server.active ? agents.filter(a => a.state === 'Working') : run.active
  const agent = agents.find((a) => a.id === selected)
  const room = run.stages.find((s) => s.id === (agent?.room ?? selected))
  const focus =
    view === 'library'
      ? focused
        ? 'desk-' + (focused.index % baySize)
        : rack
      : selected
  const occupants = view === 'library' ? desks.map(d => d ? '1' : '0').join('') : ''
  const mode = {
    view,
    lobby: lobby && view === 'building',
    preview,
    selected: sceneVisible || preview ? focus : '',
    evening,
    motion,
    quality,
    occupants,
    links,
    activity: view === 'library' ? activity : '',
  }
  useEffect(() => {
    document.documentElement.style.colorScheme = evening ? 'dark' : 'light'
    try {
      localStorage.setItem('atomix.theme', evening ? 'dark' : 'light')
      localStorage.setItem('atomix.motion', String(motion))
      localStorage.setItem('atomix.quality', quality)
    } catch {
      /* The current tab remains usable without storage. */
    }
  }, [evening, motion, quality])
  const show = (next: Mode | 'Desks' | '') => {
    panel(next)
    select('')
    if (next && next !== 'Desks') remember(next)
  }
  function openUtility(id: Utility) {
    setUtility(id)
    select('')
    panel('Services')
  }
  function moveAgent(id: string, index: number) {
    const desk = ops.desks.find(d => d.id === id)
    if (!desk || desk.index === index) return
    const swap = ops.desks.find(d => d.index === index)
    if (ops.move(id, index)) {
      setBay(Math.floor(index / baySize))
      notify(swap ? desk.title + ' swapped desks with ' + swap.title : desk.title + ' moved to desk ' + deskNumber(index))
    } else if (side !== 'Desks') show('Desks')
  }
  const services = { ops, data, connected, sample: standalone, open: openUtility }
  const move = useRef<(from: number, to: number) => void>(() => {})
  move.current = (from, to) => {
    const source = desks[from]
    if (source) moveAgent(source.id, currentBay * baySize + to)
  }
  const route = (next: 'canvas' | 'building' | 'agents' | 'skills' | 'archive' | 'lobby') => {
    setLobby(next === 'lobby')
    const url = new URL(location.href)
    url.searchParams.set('view', next)
    history.replaceState(null, '', url)
  }
  const overview = (next: View) => {
    navigate(next === 'library' ? 'Agents' : 'Office')
    setSurface('office')
    start3d(true)

    route('building')
    show(next === 'floor' && innerWidth > 1040 ? 'Query' : next === 'library' && (innerWidth > 1040 || failed) ? 'Desks' : '')
    change(next)
    if (sceneVisible && view === next) engine.current?.fit()
  }
  const openCanvas = () => {
    navigate('Office')
    setSurface('canvas')

    route('canvas')
    show('Query')
  }
  const create: typeof work.create = () => {
    server.close()
    work.create()
    openCanvas()
  }
  const directory = () => {
    filterAgents('')
    navigate('Agents')
    change('library')
    setSurface('canvas')

    show('')
    route('agents')
  }
  const visit = (next: Page) => {
    if (next === 'Agents') return directory()
    if (next === 'Office') return overview('floor')
    if (next === 'Skills/Tools') { filterSkills(''); route('skills') }
    if (next === 'Archive') route('archive')
    navigate(next)
    if (preview) setSurface('canvas')
    show('')
  }
  const switchView = (canvas: boolean) => {
    if (canvas) {
      if (page === 'Agents') return directory()
      if (server.active) return openCanvas()
      return create()
    }
    if (!server.active && !run.revision && !run.session.messages.length) work.pick(starter.id)
    const destination = page === 'Agents' || editor ? 'library' : 'floor'
    overview(destination)
    if (preview) show('')
  }
  const expandOffice = () => {
    const box = host.current?.closest('.work-window')
    if (!motion || !preview || !box || !host.current) return switchView(false)
    if (transition.current?.playState === 'running') return
    transition.current = moveScene(host.current, box.getBoundingClientRect(), true)
    transition.current.onfinish = () => switchView(false)
  }
  const workflow = (id: string) => {
    if (!id) return switchView(true)
    const desk = ops.desks.find((d) => 'desk:' + d.id === id)
    const fromScene = (sceneVisible || preview) && !failed
    if (!desk) return
    server.close()
    work.pick(desk.id)
    if (fromScene) {
      setBay(Math.floor(desk.index / baySize))
      change('library')
    }
    if (fromScene && !preview && motion && host.current?.clientWidth)
      beforeDock.current = host.current.getBoundingClientRect()
    navigate('Office')
    setSurface(fromScene ? 'docked' : 'canvas')
    if (fromScene) start3d(true)
    show('')
    ops.dismiss()
    route(fromScene ? 'building' : 'canvas')
  }
  const canvas = (id: string) => {
    server.close()
    if (ops.desks.some((d) => d.id === id)) return workflow('desk:' + id)
    work.pick(id)
    openCanvas()
  }
  const inspect = (id: string) => {
    show('Workers')
    select(id)
  }
  const locate = (id: string) => {
    overview('floor')
    show('Workers')
    select(id)
  }
  const openDesk = (id: string) => {
    server.close()
    const desk = ops.desks.find((d) => d.id === id)
    if (!desk) return
    overview('library')
    work.pick(id)
    setBay(Math.floor(desk.index / baySize))
    if (ops.ready) ops.dismiss()
    show('Desks')
    select(id)
  }
  const choose = (id: string) => {
    if (id) openDesk(id)
    else {
      if (ops.ready) ops.dismiss()
      show('Desks')
    }
  }
  const queryDesk = (id?: string) => {
    server.close()
    if (!id) return create()
    work.pick(id)
    show('Query')
  }
  const hit = useRef<(id: string) => void>(() => {})
  hit.current = (id) => {
    if (id === 'database' || id === 'runtime') openUtility(id)
    else if (id === 'floor') overview('floor')
    else if (id.startsWith('desk-')) {
      const desk = desks[Number(id.slice(5))]
      if (desk) workflow('desk:' + desk.id)
    } else inspect(id)
  }
  const actions = {
    ops,
    work: {
      ...work,
      pick: (id: string, version?: number) => {
        server.close()
        if (preview && id !== run.session.id) change('library')
        work.pick(id, version)
      },
      create,
      send: (prompt: string) => {
        if (!prompt.trim() || work.busy) return
        work.send(prompt)
        openCanvas()
      },
      compose: (spec: Parameters<typeof work.compose>[0]) => {
        work.compose(spec)
        openCanvas()
      },
    },
    inspect,
    show,
    canvas,
    locate,
    openDesk,
    workflow,
  }
  const initial = useRef(mode)
  initial.current = mode
  useEffect(() => {
    if (failed || !started3d) return
    let cancelled = false
    import('@/plugins/office3d/atomix/Studio')
      .then(async ({ mount, acquire }) => {
        if (cancelled) return
        const art = await acquire()
        if (cancelled) {
          art.dispose()
          return
        }
        engine.current = mount(
          host.current!,
          {
            enter: (id) => hit.current(id),
            move: (from, to) => move.current(from, to),
            error: () => fallback(true),
          },
          initial.current,
          art,
        )
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err)
          fallback(true)
        }
      })
    return () => {
      cancelled = true
      engine.current?.dispose()
      engine.current = null
    }
  }, [reload, failed, started3d])

  useEffect(() => {
    engine.current?.update(initial.current)
  }, [page, flat, editor, view, lobby, focus, evening, motion, quality, occupants, links, mode.activity, currentBay])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !assistant && !e.defaultPrevented) {
        if (side || selected) show('')
        else if (preview) expandOffice()
        else if (page !== 'Office') visit('Office')
      }
    }
    const fs = () => expand(!!document.fullscreenElement)
    document.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', fs)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('fullscreenchange', fs)
    }
  })

  return (
    <Enterprise.Provider value={server}>
    <div
      className={
        'studio' + (sceneVisible && view === 'floor' && agent && side === 'Workers' ? ' inspecting-worker' : '') + (side ? ' with-drawer' : '') + (evening ? ' evening' : '') + (!motion ? ' still' : '')
      }
    >
      <header>
        <button
          className="icon assistant-trigger"
          title="Personal assistant"
          aria-label="Personal assistant"
          aria-haspopup="dialog"
          aria-expanded={assistant}
          onClick={startChat}
        >
          <img src="/vnpt-ai.svg" width="36" height="28" alt="" />
        </button>
        <button
          className="brand"
          title={product + ' | ' + tagline}
          aria-label={product + ' home'}
          onClick={() => overview('building')}
        >
          <Wordmark />
        </button>
        <div className="switch-mode" role="group" aria-label="Office view">
          <button aria-label="3D view" aria-pressed={sceneVisible} onClick={() => { if (!sceneVisible) expandOffice() }}>
            <Box />
            3D
          </button>
          <button
            aria-label="Canvas"
            aria-pressed={inStudio && flat}
            onClick={() => switchView(true)}
          >
            <Layers />
            Canvas
          </button>
        </div>
        <Finder {...actions}
          filter={page === 'Skills/Tools' ? skillFilter : page === 'Agents' && flat ? agentFilter : undefined}
          label={page === 'Skills/Tools' ? 'Search skills and tools' : 'Search agents'}
          onFilter={page === 'Skills/Tools' ? filterSkills : filterAgents} />
        <span className="flex" />
        {!connected && <span role="status">Offline</span>}
        <Icon name={evening ? 'Light mode' : 'Dark mode'} click={() => night(!evening)}>
          {evening ? <Sun /> : <Moon />}
        </Icon>
        {document.fullscreenEnabled && (
          <Icon
            name={full ? 'Exit full screen' : 'Full screen'}
            click={() =>
              void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
                () => expand(!!document.fullscreenElement),
              )
            }
          >
            {full ? <Shrink /> : <Maximize />}
          </Icon>
        )}
        <button
          className="query-trigger primary"
          aria-label="Query"
          aria-expanded={side === 'Query'}
          onClick={() => show(side === 'Query' ? '' : 'Query')}
        >
          <MessageSquare />
          <span>Query</span>
        </button>
      </header>
      <main>
        <nav className="rail" aria-label="Studio">
          {views.map(([name, Symbol]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-current={page === name ? 'page' : undefined}
              onClick={() => visit(name)}
            >
              <Symbol />
            </button>
          ))}
          <span className="account-face" title={signedIn() ? 'Builder · Demo' : 'Guest'} aria-label={signedIn() ? 'Builder' : 'Guest'} role="img">
            {signedIn() ? 'B' : 'G'}
          </span>
          {signedIn() ? (
            <button aria-label="Log out" title="Log out" onClick={endDemo}><LogOut /></button>
          ) : (
            <button aria-label="Log in" title="Log in" onClick={() => location.assign('/login')}><LogIn /></button>
          )}
        </nav>
        <div className="work-window">
          {(sceneVisible || (page === 'Office' && !editor && !server.active)) && (
            <button
              className="island peek"
              aria-label="Toggle workspace panel"
              title="Toggle workspace panel"
              aria-expanded={!!side}
              onClick={() => show(side ? '' : !flat && view === 'library' ? 'Desks' : lastPanel)}
            >
              <PanelRightOpen />
            </button>
          )}
          <div
            className={'scene-shell' + (preview ? ' flow-preview' : '')}
            hidden={!sceneVisible && !preview}
          >
            <section className="viewport" aria-label="Virtual office">
              <div
                className="world"
                inert={preview}
                ref={host}
                data-working={active.map((a) => a.id).join(',')}
              >
                {!failed &&
                  view === 'library' &&
                  desks.map((desk, slot) => desk && (
                    <button
                      className="tag desk-tag"
                      key={desk.id}
                      data-slot={slot}
                      data-anchor={'desk-' + slot}
                      onClick={() => workflow('desk:' + desk.id)}
                      aria-label={'Inspect ' + desk.title + ' at desk ' + deskNumber(desk.index)}
                      title={desk.title + ' · ' + deskStatus(desk, ops.records[desk.id]) + ' · Drag to move'}
                    >
                      <span style={{ background: '#' + slots[slot].color.toString(16).padStart(6, '0') }}>
                        {deskNumber(desk.index)}
                      </span>
                      <strong>{desk.title}</strong>
                      {ops.records[desk.id]?.due > 0 && <i className="scheduled" />}
                    </button>
                  ))}
                {!failed && view === 'library' && !focused && !rack && <RackMarkers {...services} />}
                {!failed && view === 'library' && !focused && !rack && vacancy >= 0 && (
                  <button
                    className="tag desk-tag vacant"
                    aria-label="New agent"
                    data-anchor="vacant"
                    data-slot={vacancy}
                    onClick={() => queryDesk()}
                  >
                    <Plus />
                    <strong>New agent</strong>
                  </button>
                )}
                {!failed &&
                  view === 'floor' &&
                  (!room
                    ? data.rooms.map((r) => (
                        <button key={r.id} data-anchor={r.id} className="tag" onClick={() => inspect(r.id)}>
                          <RoomIcon id={r.id} />
                          <span className="label-long">{r.name}</span>
                          <span className="label-short">{info(r.id)[2]}</span>
                          {server.active && <small className="sv-room">
                            {agents.filter(a=>a.room===r.id && a.state==='Done').length}/{agents.filter(a=>a.room===r.id).length}
                          </small>}
                        </button>
                      ))
                    : agents
                        .filter((a) => a.room === room.id)
                        .map((a) => (
                          <button
                            data-anchor={a.id}
                            className="tag pin"
                            key={a.id}
                            onClick={() => inspect(a.id)}
                          >
                            <i className={a.state} />
                            {a.name}
                            <em>{a.state}</em>
                          </button>
                        )))}
              </div>
              {failed && (
                <div className="unavailable">
                  <Layers />
                  <strong>3D view unavailable</strong>
                  <p>Enable WebGL 2 to explore the building. Your team and tasks are still available.</p>
                  <button
                    className="primary"
                    onClick={() => {
                      fallback(false)
                      retry((n) => n + 1)
                    }}
                  >
                    Retry 3D
                  </button>
                </div>
              )}
              <div className="tools top">
                {!failed && (
                  <div className="island toggle floor-tabs">
                    <button aria-pressed={view === 'floor'} onClick={() => overview('floor')}>
                      <Layers />
                      Agentic Factory
                    </button>
                    <button aria-pressed={view === 'library'} onClick={() => overview('library')}>
                      <Bot />
                      Agents
                    </button>
                  </div>
                )}
              </div>
              {notice && !preview && view === 'library' && <div className="seat-notice" role="status">{notice}</div>}
              {!failed && view === 'library' && (
                <div className="island bay-controls">
                  <button onClick={() => choose('')} aria-label="Desk directory">
                    <List />
                    Desks · {ops.desks.length}
                  </button>
                  {pages > 1 && (
                    <>
                      <button
                        aria-label="Previous bay"
                        disabled={!currentBay}
                        onClick={() => {
                          setBay(currentBay - 1)
                          show('')
                        }}
                      >
                        <ChevronLeft />
                      </button>
                      <small>
                        Bay {currentBay + 1} / {pages}
                      </small>
                      <button
                        aria-label="Next bay"
                        disabled={currentBay + 1 === pages}
                        onClick={() => {
                          setBay(currentBay + 1)
                          show('')
                        }}
                      >
                        <ChevronRight />
                      </button>
                    </>
                  )}
                  <button aria-label="Arrange desks" title="Arrange desks" onClick={() => openUtility('arrange')}>
                    <Move />
                  </button>
                  <button
                    className="create-desk"
                    aria-label="Create in Agentic Factory"
                    onClick={() => queryDesk()}
                  >
                    <Plus />
                  </button>
                </div>
              )}
              {!failed && view === 'building' && (
                <button className="island enter" onClick={() => overview('floor')}>
                  <Building2 />
                  <span>Go to Agentic Factory</span>
                  <ArrowRight />
                </button>
              )}
              {preview && (
                <button
                  className="expand-scene"
                  aria-label="Back to 3D"
                  title="Back to 3D"
                  onClick={expandOffice}
                >
                  <span className="stream-state">{failed ? 'Unavailable' : '3D'}</span>
                  <span className="stream-caption">
                    <strong>{focused?.title ?? agents.find((a) => a.id === focus)?.name}</strong>
                    <Maximize />
                  </span>
                </button>
              )}
            </section>
          </div>
          {page === 'Office' && editor && (
            <Workflows
              scope={scope}
              choose={workflow}
              preview={preview}
              dismissPanel={() => show('')}
              work={work}
              ops={ops}
              inspect={openDesk}
              hiddenPanel={!!side}
              editTool={() => show('Query')}
            />
          )}
          {page === 'Office' && flat && server.active &&
            <EnterpriseCanvas key={server.job?.id} query={() => show('Query')} activity={() => show('Activity')} panel={!!side}/>}
          {page === 'Office' && flat && !editor && !server.active && (
            <CanvasStart
              work={work}
              ops={ops}
              choose={workflow}
              activity={() => show('Activity')}
              query={() => {
                show('Query')
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLTextAreaElement>('.query-body textarea[aria-label="Message Query"]')
                    ?.focus(),
                )
              }}
            />
          )}
          {page === 'Skills/Tools' ? (
            <SkillLibrary work={work} search={skillFilter} clear={() => filterSkills('')} openQuery={() => { server.close(); openCanvas() }} openCanvas={canvas} />
          ) : page === 'Settings' ? (
            <section className="workspace settings" aria-label="Settings workspace">
              <div className="work-tools">
                <h2>Settings</h2>
              </div>
              <div className="work-scroll">
                <div className="detail-content preferences">
                  <h3>Appearance</h3>
                  <label>
                    <input type="checkbox" checked={evening} onChange={() => night(!evening)} /> Dark mode
                  </label>
                  <label>
                    <input type="checkbox" checked={!motion} onChange={(e) => animate(!e.target.checked)} />{' '}
                    Reduce motion
                  </label>
                  <label className="render-quality">
                    Rendering quality
                    <select value={quality} onChange={(e) => setQuality(e.target.value as Quality)}>
                      <option value="auto">Automatic</option>
                      <option value="enhanced">Enhanced</option>
                      <option value="standard">Standard</option>
                    </select>
                  </label>
                  <p>
                    Enhanced adds glass reflections, contact shading and a subtle glow on supported devices.
                    Choose Standard for smoother navigation.
                  </p>

                  <h3>Workspace</h3>
                  <p>{privateWorkspace ? 'Private workspace · Synthetic data' :
                    signedIn() ? 'Signed in as Builder · Demo account' : 'Public demo · Guest'}</p>
                  <div className="row">
                    {signedIn() ? (
                      <button className="light-button" onClick={endDemo}>Sign out</button>
                    ) : (
                      <button className="light-button" onClick={() => location.assign('/login')}>Log in</button>
                    )}
                    <button className="link-button" onClick={() => location.assign('/')}>Factory tour</button>
                  </div>
                  <h3>About {product}</h3>
                  <p>{fullName}</p>
                  <p>{tagline}</p>
                  <p>{eventName}</p>
                  <p>
                    Describe your goal in Query. The factory assembles rules and simulated model skills for your workflow.
                    In Agents, inspect a desk to run or schedule it. Sessions are saved in this browser.
                  </p>
                  <p>
                    In Agentic Factory, drag to pan and Shift-drag to orbit. In Building, drag vertically to
                    fly, right-drag to pan, or use WASD and Q/E. Scroll to zoom. Home resets the camera.
                  </p>

                  <p className="credits">
                    Tower inspired by VNPT headquarters in Hanoi. Original figures by ATOMIX. Environment and furnishings from{' '}
                    <a href={privateWorkspace ? undefined : 'https://polyhaven.com/'} rel="noreferrer" target="_blank">
                      Poly Haven
                    </a>
                    , materials from{' '}
                    <a href={privateWorkspace ? undefined : 'https://ambientcg.com/'} rel="noreferrer" target="_blank">
                      ambientCG
                    </a>{' '}
                    and facial mesh from MakeHuman (CC0).{' '}
                    <a
                      href={privateWorkspace ? undefined : 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept'}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Car Concept
                    </a>{' '}
                    by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH,{' '}
                    <a href={privateWorkspace ? undefined : 'https://creativecommons.org/licenses/by/4.0/'} target="_blank" rel="noreferrer">
                      CC BY 4.0
                    </a>
                    . Mesh, paint and textures adapted for the web.
                  </p>
                </div>
              </div>
            </section>
          ) : (
            !sceneVisible && page !== 'Office' && <DirectoryPage key={page} {...actions} page={page} filter={agentFilter} />
          )}
          <button
            className="assistant-float"
            aria-label="Chat with personal assistant"
            aria-haspopup="dialog"
            aria-expanded={assistant}
            title="Personal assistant"
            onClick={startChat}
          >
            <img src="/vnpt-ai.svg#symbol" width="36" height="36" alt="" />
          </button>
        </div>
        {side === 'Services' ? (
          <Infrastructure {...services} active={utility} back={() => choose('')} close={() => show('')} move={moveAgent} />
        ) : side === 'Desks' ? (
          <DeskPanel
            workflow={workflow}
            ops={ops}
            selected={selected}
            choose={choose}
            query={queryDesk}
            close={() => show('')}
          />
        ) : (
          side && <Sidebar {...actions} selected={selected} mode={side} close={() => show('')} />
        )}
      </main>
      {assistant && <PersonalAssistant close={() => openAssistant(false)} />}
    </div>
    </Enterprise.Provider>
  )
}
