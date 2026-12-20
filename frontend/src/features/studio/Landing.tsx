import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, CirclePlay, Eye, EyeOff,
  Blocks, BrainCircuit, Database, Layers, LogIn, Menu, MoveHorizontal, Pause, Play, RotateCcw, Rss, Server, Sparkles, X,
} from 'lucide-react'
import type { showroom } from '@/plugins/office3d/atomix/Showroom'
import { Wordmark, eventName, product, fullName, tagline } from './Brand'
import { demo, enterDemo, signedIn } from './DemoAccount'
import { Portrait } from './Portrait'
import { evaluate, radar } from './pipeline'
import sample from './sample.json'
import './landing.css'

const chapters = [
  { name: 'Build', headline: product, focus: '', body: tagline },
  { name: 'Office', headline: 'Shape every', focus: 'step.',
    body: 'Explore the team inside VNPT Tower. Open your agent’s desk to inspect its workflow and add skills.' },
  { name: 'Ship', headline: 'Ship your', focus: 'AI agent.',
    body: 'Run a workflow at its desk or download an offline tool. Review each run in Archive.' },
]
const building = '/?view=building'
const targets = ['/?view=canvas', building, '/?view=agents']

function Brand() {
  return <a className="brand-lockup" href="/" aria-label={product + ' homepage'}><Wordmark /></a>
}
function Top({ login }: { login: boolean }) {
  const [menu, show] = useState(false)
  return (
    <header className="front-top" onKeyDown={e => { if (e.key === 'Escape') show(false) }}>
      <Brand />
      <nav aria-label="Main navigation" data-open={menu} onClick={() => show(false)}>
        <a href="/#sovereignty">Sovereignty</a>
        <a href="/#product">Product</a>
        <a href="/#workflow">Workflow</a>
        <a href="/#team">Meet the team</a>
      </nav>
      <div className="top-actions">
        {login ? <a href="/">Back to tour</a> : !signedIn() && <a href="/login"><LogIn />Log in</a>}
        <a className="blue-cta" href={building}>{login ? 'Try as guest' : 'Open factory'}<ArrowUpRight /></a>
      </div>
      <button className="mobile-links" aria-expanded={menu} aria-label="Menu" onClick={() => show(!menu)}>
        {menu ? <X /> : <Menu />}
      </button>
    </header>
  )
}

function LoginCard() {
  const [user, username] = useState(demo.username)
  const [key, password] = useState(demo.password)
  const [visible, show] = useState(false)
  const [error, fail] = useState('')
  return (
    <form className="sign-card" id="sign-in" aria-labelledby="sign-title" onSubmit={e => {
      e.preventDefault()
      fail(enterDemo(user, key))
    }}>
      <div className="sign-title">
        <h2 id="sign-title">Sign in</h2>
        <span>Demo account</span>
      </div>
      <p>Explore the sample workspace with the details below. Use demo credentials only.</p>
      <label htmlFor="username">Username</label>
      <input id="username" autoComplete="off" spellCheck={false} autoCapitalize="none"
        required value={user} onChange={e => username(e.target.value)} maxLength={64} />
      <label htmlFor="password">Password</label>
      <div className="password-box">
        <input id="password" required autoComplete="off" maxLength={96} type={visible ? 'text' : 'password'}
          value={key} onChange={e => password(e.target.value)} />
        <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}
          onClick={() => show(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
      </div>
      {error && <p className="demo-error" role="alert">{error}</p>}
      <button className="blue-cta">Sign in <ArrowRight /></button>
      <button className="refill" type="button" onClick={() => {
        username(demo.username); password(demo.password); show(false); fail('')
      }}><RotateCcw /> Restore demo</button>
    </form>
  )
}

function revealProduct(track: HTMLElement, progress: number, remaining: number) {
  const ramp = (from: number, to: number) => {
    const p = Math.max(0, Math.min(1, (progress - from) / (to - from)))
    return p * p * (3 - 2*p)
  }
  const style = track.parentElement!.style
  style.setProperty('--opening', String(ramp(0, .72)))
  style.setProperty('--tour-visibility', progress >= .72 ? 'hidden' : 'visible')
  style.setProperty('--intro-label', String(ramp(.22, .37)))
  style.setProperty('--intro-title', String(ramp(.31, .48)))
  style.setProperty('--intro-focus', String(ramp(.40, .57)))
  // Let the actual Product heading leave the pin in normal document flow.
  style.setProperty('--hold', Math.max(0, remaining) + 'px')
}

function Hero({ login }: { login: boolean }) {
  const stage = useRef<HTMLElement>(null)
  const steps = useRef<HTMLDivElement>(null)
  const tail = useRef<HTMLDivElement>(null)
  const [explored, setExplored] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof showroom> | null>(null)
  const [chapter, pick] = useState(0)
  const [failed, fallback] = useState(false)
  const [reduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [paused, pause] = useState(reduced)
  const [orbit, rotate] = useState(0)
  const drag = useRef<{ x: number; start: number } | null>(null)
  const progress = useRef(0)
  const view = useRef({ paused, orbit })
  const active = chapters[chapter]
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { reduce(preference.matches); pause(preference.matches) }
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (failed) return
    let gone = false
    const fail = () => { if (!gone) fallback(true) }
    void import('@/plugins/office3d/atomix/Showroom').then(async ({ showroom, acquire }) => {
      if (gone || !canvas.current) return
      if (!canvas.current.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })) return fail()
      const art = await acquire(reduced ? 'tour' : 'district')
      if (gone || !canvas.current) { art.dispose(); return }
      try { engine.current = showroom(canvas.current, login, fail, art, pick) }
      catch { art.dispose(); fail(); return }
      engine.current.update(progress.current, view.current.paused, view.current.orbit)
    }).catch(fail)
    return () => { gone = true; engine.current?.dispose(); engine.current = null }
  }, [login, failed, reduced])
  useEffect(() => {
    view.current = { paused, orbit }
    function update() {
      const track = stage.current!
      const travel = steps.current?.offsetHeight ?? 0
      if (!explored && window.scrollY > 0) setExplored(true)
      if (!login && !reduced && travel > 10) {
        const top = track.getBoundingClientRect().top
        const pos = Math.max(0, -top / travel) * 2.5
        const length = tail.current!.offsetHeight
        const remaining = top + travel + length
        revealProduct(track, 1 - remaining / Math.max(1, length), Math.min(remaining, length))
        const step = Math.floor(pos)
        const blend = Math.min(1, Math.max(0, (pos - step - 0.31) / 0.69))
        // The camera eases this interval once as it frames the next model.
        progress.current = Math.min(2, step + blend)
        if (failed || !engine.current) pick(Math.round(progress.current))
      } else progress.current = chapter
      engine.current?.update(progress.current, paused, orbit)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      removeEventListener('scroll', update)
      removeEventListener('resize', update)
    }
  }, [login, paused, reduced, chapter, orbit, failed, explored])
  useEffect(() => {
    if (!login || paused) return
    const timer = setInterval(() => {
      if (!document.hidden && !drag.current) pick(current => (current + 1) % chapters.length)
    }, 8500)
    return () => clearInterval(timer)
  }, [paused, login, chapter])
  function go(i: number) {
    rotate(0)
    const travel = steps.current?.offsetHeight ?? 0
    if (reduced || login || travel < 10) {
      pick(i)
      if (login) pause(true)
    } else {
      window.scrollTo({ top: Math.max(0, (i + (i > 0 ? 0.06 : 0)) / 2.5 * travel), behavior: 'smooth' })
    }
  }
  return (
    <section className="journey" ref={stage} aria-label={login ? 'Demo sign-in' : 'Factory tour'}>
      <div className="journey-pin">
        <div className="world-frame">
          <div className="tour-stage" data-still={failed}>
            <div className="tour-poster" style={{ backgroundImage: 'url(/tour-' + chapter + '.webp)' }} />
            {!failed && <canvas ref={canvas} tabIndex={0} aria-label="3D factory. Drag or use arrow keys to turn. Home resets the view."
              onPointerDown={e => {
                drag.current = { x: e.clientX, start: orbit }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={e => {
                if (drag.current) rotate(Math.max(-0.96, Math.min(0.89, drag.current.start + (drag.current.x - e.clientX) / 320)))
              }}
              onLostPointerCapture={() => { drag.current = null }}
              onKeyDown={e => {
                if (!['ArrowRight', 'ArrowLeft', 'Home'].includes(e.key)) return
                e.preventDefault()
                rotate(old => e.key === 'Home' ? 0 : Math.max(-0.96, Math.min(0.89, old + (e.key === 'ArrowLeft' ? -0.16 : 0.16))))
              }} />}
          </div>
          <div className="front-wash" aria-hidden="true" />
          <Top login={login} />
          {login ? <>
            <div className="tour-copy"><h1>Welcome <br />back<span>.</span></h1><p>{eventName}</p></div>
            <LoginCard />
          </> : (
            <div className="tour-copy">
              <div className="tour-eyebrow"><i />{eventName}</div>
              <div className="chapter-copy" key={chapter} data-brand={chapter === 0}>
                <h1><span className="headline-line"><span>{active.headline}</span></span>{' '}
                  {active.focus && <span className="headline-line"><span>{active.focus}</span></span>}</h1>
                <p>{active.body}</p>
                {chapter === 0 && <div className="atoms-expansion">{fullName}</div>}
              </div>
              <div className="tour-actions">
                <a className="blue-cta" href={targets[chapter]}>{['Build an agent', 'Enter VNPT Tower', 'Explore agents'][chapter]}<ArrowUpRight /></a>
                <a className="outline-cta" href="#workflow"><CirclePlay />See workflow</a>
              </div>
            </div>
          )}
          {!login && !explored && (
            <button className="next-stop" data-paused={paused} onClick={() => chapter < 2 ? go(chapter + 1) : location.assign('#sovereignty')}>
              {reduced ? 'Explore' : 'Scroll to explore'} <ArrowDown />
            </button>
          )}
          <div className="chapter-nav" aria-label="Tour chapters">
            {chapters.map(({ name }, i) => <button key={name} aria-pressed={chapter === i} onClick={() => go(i)}>
              <small>0{i + 1}</small>{name}
            </button>)}
          </div>
          {!failed && <div className="tour-tools">
            <span className="orbit-hint"><MoveHorizontal />Drag to rotate</span>
            {orbit !== 0 && <button onClick={() => rotate(0)} aria-label="Reset camera"><RotateCcw /></button>}
            <button aria-label={paused ? 'Play tour' : 'Pause tour'} onClick={() => pause(!paused)}>
              {paused ? <Play /> : <Pause />}
            </button>
          </div>}
        </div>
        {!login && <div className="tour-circle" aria-hidden="true" />}
      </div>
      {!login && <>
        <div className="tour-steps" ref={steps} aria-hidden="true" />
        <div className="tour-tail" ref={tail} aria-hidden="true" />
      </>}
    </section>
  )
}

const pillars = [
  [Database, 'Data Sovereignty', 'Ngân hàng kiểm soát dữ liệu và nơi xử lý dữ liệu.',
    'The bank controls its data and decides where processing takes place.'],
  [Server, 'Infrastructure Sovereignty', 'Triển khai trên On-Premises hoặc Private Cloud do ngân hàng kiểm soát.',
    'Run the factory on-premises or in a private cloud controlled by the bank.'],
  [BrainCircuit, 'AI Sovereignty', 'Chủ động lựa chọn mô hình AI, nhà cung cấp và chính sách thực thi.',
    'Choose the AI models, providers and execution policies for each workflow.'],
  [Blocks, 'Software Sovereignty', 'Ngân hàng sở hữu, quản lý và tái sử dụng các công cụ được AI tạo ra.',
    'The bank owns, manages and reuses the tools its teams create with AI.'],
] as const

function Sovereignty() {
  const [language, select] = useState<'vi' | 'en'>('vi')
  return (
    <section className="front-section sovereignty" id="sovereignty" aria-labelledby="sovereignty-heading">
      <div className="product-intro">
        <div className="story-label">01 / ATOMS Sovereign</div>
        <h2 id="sovereignty-heading"><span>Four pillars of</span>{' '}<span>sovereignty.</span></h2>
      </div>
      <p className="atoms-pitch">ATOMS Sovereign is a multi-agent software factory that empowers banking teams to build, validate, and deploy their own applications while retaining control over their data, infrastructure, and software.</p>
      <div className="sovereign-options">
        <span>Private VPC <i /> On-Premises</span>
        <div role="group" aria-label="Pillar descriptions">
          <button lang="vi" aria-pressed={language === 'vi'} onClick={() => select('vi')}>Tiếng Việt</button>
          <button aria-pressed={language === 'en'} onClick={() => select('en')}>English</button>
        </div>
      </div>
      <div className="sovereign-grid">
        {pillars.map(([Icon, title, vi, en], index) => (
          <article key={title}>
            <div><Icon /><small>0{index + 1}</small></div>
            <h3>{title}</h3>
            <p lang={language}>{language === 'vi' ? vi : en}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function Product() {
  const story = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!story.current || !('IntersectionObserver' in window)) return
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.remove('story-pending')
        reveal.unobserve(entry.target)
      }
    }, { rootMargin: '0px 0px -4% 0px' })
    const parts = story.current.querySelectorAll('.story-label, h2, .feature-grid a, .radar-preview p, .radar-preview a, .tour-example, .department-tour')
    for (const el of parts) {
      if (el.closest('.product-intro') || el.getBoundingClientRect().top < innerHeight) continue
      el.classList.add('story-reveal','story-pending')
      reveal.observe(el)
    }
    return () => reveal.disconnect()
  }, [])
  const [filtered, filter] = useState(false)
  const [expanded, select] = useState('engineering')
  const results = evaluate(radar()).lines.filter(item => !filtered || item.startsWith('Robotics'))
  return (
    <div className="front-story" ref={story}>
      <Sovereignty />
      <section className="front-section" id="product">
        <div>
          <div className="story-label">02 / Product</div>
          <h2><span>One workspace,</span>{' '}<span>from idea to agent.</span></h2>
        </div>
        <div className="feature-grid">
          {[
            ['Query', 'Start with a conversation', 'Type or say what you want to automate. Ask the factory to revise a step as you work.', '/?view=canvas', 'iris'],
            ['Canvas', 'See the logic', 'Drag skills onto a workflow. Check exactly what each node receives and returns.', '/?view=canvas', 'mia'],
            ['Agents', 'Run from the floor', 'Open an agent’s desk to set a schedule, chain another agent or review recent runs.', '/?view=agents', 'jude'],
          ].map(([name, title, detail, href, id]) =>
            <a href={href} key={name}><div><Portrait id={id} /><ArrowUpRight /></div>
              <small>{name}</small><h3>{title}</h3><p>{detail}</p>
            </a>)}
        </div>
      </section>
      <section className="front-section radar-preview" id="workflow">
        <div>
          <div className="story-label">03 / Sample workflow</div>
          <h2>Eight updates.<br />One daily brief.</h2>
          <p>Industry Radar checks sample posts from X, Facebook and RSS, removes duplicates and skips stories it has seen before.</p>
          <a className="blue-cta" href="/?view=agents">Explore Industry Radar<ArrowRight /></a>
        </div>
        <div className="tour-example">
          <div className="tour-graph"><Rss /><i /><Layers /><i /><Sparkles /><i /><Check /></div>
          <div className="example-row"><b>Daily brief</b>
            <button aria-pressed={filtered} onClick={() => filter(!filtered)}>{filtered && <Check />} Robotics only</button>
          </div>
          <div aria-live="polite">
            {results.map(value => {
              const [topic, headline] = value.split(' — ')
              return <div className="example-news" key={value}><span>{topic}</span>{headline}</div>
            })}
          </div>
        </div>
      </section>
      <section className="front-section" id="team">
        <div className="story-label">04 / Inside the factory</div>
        <h2>Meet the team.</h2>
        {sample.rooms.map(r => (
          <div key={r.id} className="department-tour">
            <button onClick={() => select(expanded === r.id ? '' : r.id)} aria-expanded={expanded === r.id}>
              <Portrait id={sample.agents.find(a => a.room === r.id)!.id} />{r.name}<ChevronDown />
            </button>
            {expanded === r.id && <div><p>{r.responsibility}</p>
              <div className="front-staff">{sample.agents.filter(a => a.room === r.id).map(a =>
                <span key={a.id}><Portrait id={a.id} /><b>{a.name}</b>{a.role}</span>)}</div>
            </div>}
          </div>
        ))}
      </section>
      <footer><Brand /><span>{eventName}</span><a href="/login">Log in <ArrowUpRight /></a></footer>
    </div>
  )
}
export function Landing({ login }: { login: boolean }) {
  useEffect(() => {
    const section = location.hash.slice(1)
    if (!login && ['sovereignty', 'product', 'workflow', 'team'].includes(section))
      document.getElementById(section)?.scrollIntoView()
  }, [login])
  return <main className={'front-page' + (login ? ' front-login' : '')}>
    <a className="tour-skip" href={login ? '#sign-in' : '#sovereignty'}>Skip tour</a>
    <Hero login={login} />
    {!login && <Product />}
  </main>
}
