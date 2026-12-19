import { useEffect, useState } from 'react'
import {
  Building2,
  Workflow,
  ClipboardCheck,
  History,
  SlidersHorizontal,
  Menu,
  LogOut,
  Radio,
  SquareArrowOutUpRight,
} from 'lucide-react'
import { installed } from '#registry'
import {
  api,
  authorize,
  protect,
  type Agent,
  type User,
  type Preferences,
  type Proposal,
} from '@/shared/api/client'
import { Icon, Notice } from '@/shared/ui'
import { Locale, time, useText } from '@/shared/i18n'
import { type Runtime, supports3d } from './runtimeConfig'
import { useRoute } from './routes'
import { AppContext, useApp } from './providers'
import { RunPage } from './pages/RunPage'
import { BuilderPage } from './pages/BuilderPage'
import { SettingsPage } from './pages/SettingsPage'

function Hkt() {
  const [now, show] = useState(time())
  useEffect(() => {
    const id = setInterval(() => show(time()), 1000)
    return () => clearInterval(id)
  }, [])
  return <code className="clock">{now.slice(0, 5)} HKT</code>
}

export default function App() {
  const { path, go } = useRoute()
  const [user, login] = useState<User>(),
    [config, configure] = useState<Runtime>(),
    [agents, setAgents] = useState<Agent[]>([]),
    [last, resume] = useState(''),
    [prefs, prefer] = useState<Preferences>()
  const [status, setStatus] = useState('loading'),
    [error, fail] = useState(''),
    [online, connect] = useState(false),
    [menu, expand] = useState(false),
    [preview, setPreview] = useState<Proposal>()
  function reload() {
    api<Agent[]>('/agents')
      .then(setAgents)
      .catch((e) => fail(String(e)))
  }
  function forget() {
    login(undefined)
    setAgents([])
    resume('')
    setPreview(undefined)
    prefer(undefined)
    expand(false)
    authorize('')
    setStatus('login')
    protect(false)
  }
  async function init() {
    try {
      fail('')
      setStatus('loading')
      const cfg = await api<Runtime>('/config')
      configure(cfg)
      if (!cfg.has_session) {
        forget()
        return
      }
      const u = await api<User>('/session')
      authorize(u.csrf)
      const capable = installed && supports3d(cfg)
      const settings: Preferences = {
        theme: 'harbour-day',
        locale: 'en-HK',
        view: capable ? 'three' : 'pixel',
        zoom: 1,
        motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
        ...u.preferences,
      }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) settings.motion = false
      if (!capable && settings.view === 'three') settings.view = 'pixel'
      const [people, runs] = await Promise.all([api<Agent[]>('/agents'), api<{ id: string }[]>('/runs')])
      setAgents(people)
      resume(runs[0]?.id ?? '')
      prefer(settings)
      login(u)
      setStatus('ready')
      connect(true)
      const saved = sessionStorage.getItem('return')
      if (saved && /^\/(runs|builder|review|activity|settings)(\/[\w-]+)?$/.test(saved)) {
        sessionStorage.removeItem('return')
        go(saved)
      }
    } catch (e) {
      if (String(e).includes('SESSION_EXPIRED')) forget()
      else {
        forget()
        fail(String(e))
      }
    }
  }
  useEffect(() => {
    const proposal = (e: Event) => setPreview((e as CustomEvent).detail)
    addEventListener('proposal', proposal)
    addEventListener('expired', forget)
    void init()
    return () => {
      removeEventListener('proposal', proposal)
      removeEventListener('expired', forget)
    }
  }, [])
  const [, page, ref] = path.split('/')
  const run = ['runs', 'review', 'activity'].includes(page) && ref ? ref : last
  useEffect(() => {
    if (run && ref && page === 'runs') resume(run)
  }, [run, ref, page])
  function save(diff: Partial<Preferences>) {
    if (!prefs) return
    const next = { ...prefs, ...diff }
    prefer(next)
    api('/preferences', next, 'PUT').catch((e) => fail(String(e)))
  }
  function signIn() {
    if (path !== '/') sessionStorage.setItem('return', path)
    location.assign('/api/v1/login')
  }
  if (!user || !config || !prefs)
    return (
      <main className="login">
        <div>
          <img width="44" src="/mark.svg" />
          <h1>ATOMIX</h1>
          <p>Trade Finance / Import invoices</p>
          <small>Sandbox · Synthetic cases only</small>
          {status === 'loading' ? (
            <p>Connecting…</p>
          ) : (
            <button className="primary wide" onClick={signIn}>
              Sign in with {config?.qa ? 'QA identity' : 'SSO'} <SquareArrowOutUpRight />
            </button>
          )}
          {error && <Notice error={error} retry={init} />}
        </div>
      </main>
    )
  const builder = page === 'builder',
    settings = page === 'settings'
  return (
    <Locale.Provider value={prefs.locale}>
      <AppContext.Provider value={{ user, config, prefs, agents, reload, save, go }}>
        <div className="app" lang={prefs.locale}>
          <header>
            <span className="mobile-only">
              <Icon label="Menu" onClick={() => expand(!menu)}>
                <Menu />
              </Icon>
            </span>
            <div className="brand">
              <img src="/mark.svg" width="28" />
              ATOMIX
            </div>
            <div className="crumb">
              <b>Trade Finance</b>
              <span>/</span>
              <span>{prefs.locale === 'en-HK' ? 'Import invoices' : '進口發票'}</span>
            </div>
            <span className="sandbox">Sandbox</span>
            <span className="spacer" />
            <span className={'connection ' + (online ? '' : 'red')}>
              <i />
              {online
                ? prefs.locale === 'en-HK'
                  ? 'Connected'
                  : '已連接'
                : prefs.locale === 'en-HK'
                  ? 'Reconnecting'
                  : '重新連接'}
            </span>
            <Hkt />
            <span className="account">
              <span>{user.name.slice(0, 2).toUpperCase()}</span>
              {user.role.replace('_', ' ')}
            </span>
            <Icon
              label="Sign out"
              onClick={async () => {
                await api('/session/logout', {})
                forget()
              }}
            >
              <LogOut />
            </Icon>
          </header>
          {error && (
            <button role="alert" className="toast" onClick={() => fail('')}>
              {error} ×
            </button>
          )}
          <div className="workspace">
            <Navigation run={run} page={page} menu={menu} close={() => expand(false)} />
            {builder ? (
              <BuilderPage
                key={ref}
                id={ref ?? 'new'}
                preview={preview}
                clear={() => setPreview(undefined)}
              />
            ) : run ? (
              <RunPage key={run} run={run} page={page} connected={online} connect={connect} />
            ) : (
              <Empty />
            )}
            {settings && (
              <div className="settings-layer">
                <SettingsPage />
              </div>
            )}
          </div>
        </div>
      </AppContext.Provider>
    </Locale.Provider>
  )
}
function Navigation({
  run,
  page,
  menu,
  close,
}: {
  run: string
  page: string
  menu: boolean
  close: () => void
}) {
  const t = useText(),
    { go } = useApp()
  const links = [
    ['runs', t('Office', '辦公室'), Building2],
    ['builder', t('Builder', '編輯器'), Workflow],
    ['review', t('Review', '覆核'), ClipboardCheck],
    ['activity', t('Activity', '活動'), History],
    ['settings', t('Settings', '設定'), SlidersHorizontal],
  ] as const
  return (
    <nav className={menu ? 'open' : ''}>
      {links.map(([path, label, Symbol]) => (
        <button
          key={path}
          title={label}
          aria-current={(page || 'runs') === path ? 'page' : undefined}
          onClick={() => {
            close()
            go('/' + path + (['runs', 'activity', 'review'].includes(path) && run ? '/' + run : ''))
          }}
        >
          <Symbol />
          {label}
        </button>
      ))}
    </nav>
  )
}
function Empty() {
  const t = useText(),
    { go } = useApp()
  return (
    <div className="empty">
      <Radio />
      <h2>{t('Start with synthetic cases', '使用模擬個案開始')}</h2>
      <button className="primary" onClick={() => go('/builder/trade_hk')}>
        {t('Open Trade Finance', '開啟貿易融資')}
      </button>
      <button onClick={() => go('/builder/new')}>{t('Start blank', '從空白開始')}</button>
    </div>
  )
}
