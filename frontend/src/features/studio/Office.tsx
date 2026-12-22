import { systemCopy } from './systemCopy'
import { roomCopy, stateLabel, teamLabel } from './factoryCopy'
import { sessionTitle } from './presets'
import type { AgentView } from './agentGuide'
import type { Graph } from './pipeline'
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
import { employeeSession, staff } from './employee'
import {
  dismissFactoryLoader, finishFactoryLoading, paintFactoryProgress, reportFactoryAssets, showFactoryLoader,
} from './factoryLoader'
import { Wordmark, product, symbol, tagline } from './Brand'
import { LanguageProvider, LanguageSwitch, localizedPath, useLanguage } from './language'
import { FactorySettings } from './FactorySettings'
import { pressFeedback, usePresence } from './factoryMotion'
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
import './factory-motion.css'
const standalone = import.meta.env.MODE === 'standalone'
const views = [
  ['Office', Home, 'Văn phòng'],
  ['Agents', Bot, 'Agent'],
  ['Skills/Tools', Blocks, 'Kỹ năng và công cụ'],
  ['Archive', Archive, 'Kho lưu trữ'],
  ['Settings', Settings, 'Cài đặt'],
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
  className = '',
}: {
  name: string
  children: ReactNode
  click: () => void
  pressed?: boolean
  className?: string
}) {
  return (
    <button className={'icon ' + className} title={name} aria-label={name} aria-pressed={pressed} onClick={click}>
      {children}
    </button>
  )
}
export function Office() {
  return <LanguageProvider><FactoryOffice /></LanguageProvider>
}

function FactoryOffice() {
  const { t } = useLanguage()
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
        const role = employeeSession()
        const r = await fetch(role ? '/api/v1/office?workspace=acb&role=' + role : '/api/v1/office', {
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10000)]),
        })
        if (!r.ok) throw Error()
        const studio: Studio = await r.json()
        if (role && studio.bank?.profile[0]?.code !== staff[role].id) throw Error()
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
  useEffect(() => {
    if (!connected && !data) dismissFactoryLoader()
  }, [connected, data])
  if (!data)
    return (
      <main className="loading">
        <img className="atoms-mark" src={symbol} alt="" />
        <strong>{product}</strong>
        {connected ? (
          <span>{t('Đang mở văn phòng…', 'Opening the office…')}</span>
        ) : (
          <>
            <span>{t('Không thể kết nối với Factory.', 'Could not connect to the studio.')}</span>
            <button
              className="primary"
              onClick={() => {
                if (new URLSearchParams(location.search).get('view') === 'building') showFactoryLoader()
                online(true)
                retry((n) => n + 1)
              }}
            >
              {t('Thử lại', 'Retry')}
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
  const { language, vi, t } = useLanguage()
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof mount> | null>(null)

  const entry = new URLSearchParams(location.search).get('view')
  const [officeView, change] = useState<View>(entry === 'agents' ? 'library' : 'building')
  const [lobby, setLobby] = useState(entry === 'lobby')
  const [page, navigate] = useState<Page>(
    entry === 'agents' ? 'Agents' : entry === 'skills' ? 'Skills/Tools'
      : entry === 'archive' ? 'Archive' : entry === 'settings' ? 'Settings' : 'Office',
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
  const operations = useOperations(work.sessions.filter((s) => s.deskSince !== undefined), data.bank)
  const ops = vi ? { ...operations, problem: systemCopy(operations.problem, vi), desks: operations.desks.map(d => ({
    ...d, title: sessionTitle(d.session, vi, d.session.versions[d.version - 1]),
  })) } : operations
  const assigned = ops.desks.find((d) => d.id === run.session.id)
  const scope = !flat || page !== 'Office' ? '' : assigned ? 'desk:' + assigned.id : ''
  const server = useEnterprise(() => openCanvas(), () => show(''), () => directory())
  const editor = !!scope && !server.active
  const visibleGraph = useRef<{id:string; graph:Graph} | undefined>(undefined)
  function agentView(): AgentView | undefined {
    if (server.active) return server.job ? {job:server.job} : undefined
    if (!assigned || !run.revision) return
    const graph = visibleGraph.current?.id === assigned.id ? visibleGraph.current.graph : undefined
    return {desk:assigned, record:ops.records[assigned.id], graph, version:run.version}
  }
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
  const main = useRef<HTMLElement>(null)
  const drawer = usePresence(side, main, '.work-drawer')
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
      notify(swap ? desk.title + t(' đã đổi bàn với ', ' swapped desks with ') + swap.title : desk.title + t(' đã chuyển đến bàn ', ' moved to desk ') + deskNumber(index))
    } else if (side !== 'Desks') show('Desks')
  }
  const services = { ops, data, connected, sample: standalone, open: openUtility }
  const move = useRef<(from: number, to: number) => void>(() => {})
  move.current = (from, to) => {
    const source = desks[from]
    if (source) moveAgent(source.id, currentBay * baySize + to)
  }
  const route = (next: 'canvas' | 'building' | 'agents' | 'skills' | 'archive' | 'lobby' | 'settings') => {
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
    if (next === 'Settings') route('settings')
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
    if (!server.active && !run.revision && !run.session.messages.length) work.pick(data.bank ? work.firstDesk : starter.id)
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
    // Inspect the record beside the employee's filtered list without starting WebGL.
    if (!data.bank || page !== 'Agents' || !flat) overview('library')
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
        work.send(prompt, agentView())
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
    if (failed) {
      dismissFactoryLoader()
      return
    }
    if (!started3d) return
    let cancelled = false
    import('@/plugins/office3d/atomix/Studio')
      .then(async ({ mount, acquire }) => {
        if (cancelled) return
        const art = await acquire((loaded, total) => {
          if (!cancelled) reportFactoryAssets(loaded, total)
        })
        if (!cancelled) await paintFactoryProgress()
        if (cancelled) {
          art.dispose()
          return
        }
        engine.current = mount(
          host.current!,
          {
            enter: (id) => hit.current(id),
            move: (from, to) => move.current(from, to),
            ready: finishFactoryLoading,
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
      onClickCapture={pressFeedback}
      className={
        'studio' + (sceneVisible && view === 'floor' && agent && side === 'Workers' ? ' inspecting-worker' : '') + (side ? ' with-drawer' : '') + (evening ? ' evening' : '') + (!motion ? ' still' : '')
      }
    >
      <header>
        <button
          className="brand"
          title={product + ' | ' + tagline}
          aria-label={t('Trang chủ ' + product, product + ' home')}
          onClick={() => overview('building')}
        >
          <Wordmark />
        </button>
        <div className="switch-mode" role="group" aria-label={t('Chế độ xem', 'Office view')}>
          <button aria-label={t('Chế độ 3D', '3D view')} aria-pressed={sceneVisible} onClick={() => { if (!sceneVisible) expandOffice() }}>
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
          label={page === 'Skills/Tools' ? t('Tìm kỹ năng và công cụ', 'Search skills and tools') : t('Tìm agent', 'Search agents')}
          onFilter={page === 'Skills/Tools' ? filterSkills : filterAgents} />
        <span className="flex" />
        {!connected && <span role="status">{t('Ngoại tuyến', 'Offline')}</span>}
        <LanguageSwitch />
        <Icon name={evening ? t('Chế độ sáng', 'Light mode') : t('Chế độ tối', 'Dark mode')} click={() => night(!evening)}>
          {evening ? <Sun /> : <Moon />}
        </Icon>
        {document.fullscreenEnabled && (
          <Icon
            className="fullscreen"
            name={full ? t('Thoát toàn màn hình', 'Exit full screen') : t('Toàn màn hình', 'Full screen')}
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
      <main ref={main}>
        <nav className="rail" aria-label="Studio">
          {views.map(([name, Symbol, vietnamese]) => (
            <button
              key={name}
              data-page={name}
              title={t(vietnamese, name)}
              aria-label={t(vietnamese, name)}
              aria-current={page === name ? 'page' : undefined}
              onClick={() => visit(name)}
            >
              <Symbol />
            </button>
          ))}
          <span className="account-face" title={data.bank ? 'ACB · ' + data.bank.profile[0].name : signedIn() ? 'Builder · Demo' : t('Khách', 'Guest')} aria-label={data.bank?.profile[0].name ?? (signedIn() ? 'Builder' : t('Khách', 'Guest'))} role="img">
            {data.bank ? staff[employeeSession() ?? 'procurement'].initials : signedIn() ? 'B' : 'G'}
          </span>
          {signedIn() ? (
            <button aria-label={t('Đăng xuất', 'Log out')} title={t('Đăng xuất', 'Log out')} onClick={endDemo}><LogOut /></button>
          ) : (
            <button aria-label={t('Đăng nhập', 'Log in')} title={t('Đăng nhập', 'Log in')} onClick={() => location.assign(localizedPath('/login', language))}><LogIn /></button>
          )}
        </nav>
        <div className="work-window">
          {(sceneVisible || (page === 'Office' && !editor && !server.active)) && (
            <button
              className="island peek"
              aria-label={t('Mở hoặc đóng bảng bên', 'Toggle workspace panel')}
              title={t('Bật hoặc tắt bảng bên', 'Toggle workspace panel')}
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
            <section className="viewport" aria-label={t('Văn phòng ảo', 'Virtual office')}>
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
                      aria-label={t('Xem ' + desk.title + ' tại bàn ', 'Inspect ' + desk.title + ' at desk ') + deskNumber(desk.index)}
                      title={desk.title + ' · ' + deskStatus(desk, ops.records[desk.id], vi) + t(' · Kéo để di chuyển', ' · Drag to move')}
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
                    aria-label={t('Tạo agent', 'New agent')}
                    data-anchor="vacant"
                    data-slot={vacancy}
                    onClick={() => queryDesk()}
                  >
                    <Plus />
                    <strong>{t('Tạo agent', 'New agent')}</strong>
                  </button>
                )}
                {!failed &&
                  view === 'floor' &&
                  (!room
                    ? data.rooms.map((r) => (
                        <button key={r.id} data-anchor={r.id} className="tag" onClick={() => inspect(r.id)}>
                          <RoomIcon id={r.id} />
                          <span className="label-long">{roomCopy(r, vi).name}</span>
                          <span className="label-short">{teamLabel(r.id, 1, info(r.id)[2], vi)}</span>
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
                            <em>{stateLabel(a.state, vi)}</em>
                          </button>
                        )))}
              </div>
              {failed && (
                <div className="unavailable">
                  <Layers />
                  <strong>{t('Không thể mở chế độ 3D', '3D view unavailable')}</strong>
                  <p>{t('Bật WebGL 2 để khám phá tòa nhà. Bạn vẫn có thể xem nhóm và công việc.',
                    'Enable WebGL 2 to explore the building. Your team and tasks are still available.')}</p>
                  <button
                    className="primary"
                    onClick={() => {
                      if (view === 'building') showFactoryLoader()
                      fallback(false)
                      retry((n) => n + 1)
                    }}
                  >
                    {t('Thử lại 3D', 'Retry 3D')}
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
                      {t('Agent', 'Agents')}
                    </button>
                  </div>
                )}
              </div>
              {notice && !preview && view === 'library' && <div className="seat-notice" role="status">{notice}</div>}
              {!failed && view === 'library' && (
                <div className="island bay-controls">
                  <button onClick={() => choose('')} aria-label={t('Danh sách agent', 'Agent list')}>
                    <List />
                    {t('Danh sách', 'Agent list')} · {ops.desks.length}
                  </button>
                  {pages > 1 && (
                    <>
                      <button
                        aria-label={t('Khu trước', 'Previous bay')}
                        disabled={!currentBay}
                        onClick={() => {
                          setBay(currentBay - 1)
                          show('')
                        }}
                      >
                        <ChevronLeft />
                      </button>
                      <small>
                        {t('Khu', 'Bay')} {currentBay + 1} / {pages}
                      </small>
                      <button
                        aria-label={t('Khu tiếp theo', 'Next bay')}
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
                  <button aria-label={t('Sắp xếp bàn', 'Arrange desks')} title={t('Sắp xếp bàn', 'Arrange desks')} onClick={() => openUtility('arrange')}>
                    <Move />
                  </button>
                  <button
                    className="create-desk"
                    aria-label={t('Tạo agent trong Factory', 'Create in Agentic Factory')}
                    onClick={() => queryDesk()}
                  >
                    <Plus />
                  </button>
                </div>
              )}
              {!failed && view === 'building' && (
                <button className="island enter" onClick={() => overview('floor')}>
                  <Building2 />
                  <span>{t('Vào Agentic Factory', 'Go to Agentic Factory')}</span>
                  <ArrowRight />
                </button>
              )}
              {preview && (
                <button
                  className="expand-scene"
                  aria-label={t('Trở về 3D', 'Back to 3D')}
                  title={t('Trở về 3D', 'Back to 3D')}
                  onClick={expandOffice}
                >
                  <span className="stream-state">{failed ? t('Không khả dụng', 'Unavailable') : '3D'}</span>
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
              visibleGraph={visibleGraph}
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
                    .querySelector<HTMLTextAreaElement>('.query-body .compose textarea')
                    ?.focus(),
                )
              }}
            />
          )}
          {page === 'Skills/Tools' ? (
            <SkillLibrary work={work} search={skillFilter} clear={() => filterSkills('')} openQuery={() => { server.close(); openCanvas() }} openCanvas={canvas} />
          ) : page === 'Settings' ? (
            <FactorySettings evening={evening} night={night} motion={motion} animate={animate}
              quality={quality} setQuality={setQuality} />
          ) : (
            !sceneVisible && page !== 'Office' && <DirectoryPage key={page} {...actions} page={page} filter={agentFilter} />
          )}
          <button
            className="assistant-float"
            aria-label={t('Trò chuyện với trợ lý cá nhân', 'Chat with personal assistant')}
            aria-haspopup="dialog"
            aria-expanded={assistant}
            title={t('Trợ lý cá nhân', 'Personal assistant')}
            onClick={startChat}
          >
            <img src="/vnpt-ai.svg#symbol" width="36" height="36" alt="" />
          </button>
        </div>
        {drawer === 'Services' ? (
          <Infrastructure {...services} active={utility} back={() => choose('')} close={() => show('')} move={moveAgent} />
        ) : drawer === 'Desks' ? (
          <DeskPanel
            workflow={workflow}
            ops={ops}
            selected={selected}
            choose={choose}
            query={queryDesk}
            close={() => show('')}
          />
        ) : (
          drawer && <Sidebar {...actions} selected={selected} mode={drawer} close={() => show('')} />
        )}
      </main>
      {assistant && <PersonalAssistant bank={data.bank} agentView={agentView} close={() => openAssistant(false)} />}
    </div>
    </Enterprise.Provider>
  )
}
