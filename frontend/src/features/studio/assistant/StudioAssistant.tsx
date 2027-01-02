import { Component, createRef, type AnimationEvent, type MouseEvent, type PointerEvent } from 'react'
import { ArrowRight, MonitorUp, Play } from 'lucide-react'
import { DemoLink } from './DemoLink'
import { plainClick } from './demoTab'
import { useLanguage } from '../language'
import { SharedAssistant } from '../SharedAssistant'
import type { PipRequest } from './queryProject'
import type { PromptDrafts } from './promptDrafts'
import { Suggestions, type SuggestionProps } from './Suggestions'
import { Pip } from '../recorder/workspace/Pip'
import invoice from './invoice-demo.svg'
import recorder from './skill-recorder.svg'
import './assistant.css'

function chooseFlight({ animationName, target, type }: AnimationEvent<HTMLDivElement>) {
  if (animationName !== 'pa-flight' || !(target instanceof SVGSVGElement)) return
  const flight = target.getAnimations().find(a => a instanceof CSSAnimation && a.animationName === animationName)
  if (!flight?.effect) return
  // Only move the next endpoint, so Pip never jumps at the start of a new leg.
  const timing = flight.effect.getComputedTiming()
  const leg = timing.currentIteration ?? 0
  const left = leg % 2 === 0
  const first = type === 'animationstart'
  delete target.dataset.nap
  if (first) {
    target.removeAttribute('data-looking')
    delete target.dataset.skipLooks
    target.style.removeProperty('--pip-right')
    target.dataset.landAt = String(1 + Math.floor(Math.random() * 2))
    target.dataset.walksBeforeNap = '0'
  }
  const land = leg >= Number(target.dataset.landAt) && target.clientWidth > 0
  const walks = Number(target.dataset.walksBeforeNap)
  const walk = land && walks > 0
  const reach = .32 + Math.random() * .78
  const lift = walk ? Number(target.dataset.lift) : Math.random() * 12 - 7
  if (land) {
    target.dataset.landAt = String(leg + 3 + Math.floor(Math.random() * 3))
    target.style.setProperty('--pip-drop', (8 - Number(target.dataset.lift)) + '%')
    if (walk) target.dataset.walksBeforeNap = String(walks - 1)
    else {
      target.dataset.walksBeforeNap = String(1 + Math.floor(Math.random() * 2))
      target.dataset.nap = 'sleep'
    }
  }
  if (walk) {
    // Travel 40% of the distance on foot during the middle 60% of this leg.
    const span = Number(target.dataset.reach) + reach
    const pairs = Math.max(2, Math.round(span * 2 + Math.random()))
    const duration = pairs * (800 + Math.random() * 200)
    const units = target.viewBox.baseVal.width / target.clientWidth
    target.style.setProperty('--pip-pairs', String(pairs))
    target.style.setProperty('--pip-time', duration + 'ms')
    target.style.setProperty('--pip-stride', `calc(var(--pip-range) * ${span * .4 * units / (2 * pairs)})`)
    flight.updatePlaybackRate(Number(timing.duration) / duration)
  } else {
    flight.updatePlaybackRate(first ? 1.5 : .83 + Math.random() * .48)
  }
  target.dataset.reach = String(reach)
  target.dataset.lift = String(lift)
  target.style.setProperty(left ? '--pip-left' : '--pip-right',
    `calc(var(--pip-range) * ${left ? -reach : reach}) ${lift}%`)
  target.style.setProperty('--pip-facing', left ? '1' : '-1')
  target.style.setProperty('--pip-ease', Math.random() < .3 ? 'cubic-bezier(.7,0,.3,1)' : 'ease-in-out')
  target.toggleAttribute('data-walking', walk)
}

function startlePip({ target }: PointerEvent<HTMLDivElement>) {
  if (!(target instanceof SVGSVGElement)) return
  if (target.dataset.nap === 'awake') delete target.dataset.nap
  if (target.dataset.nap !== 'sleep') return
  target.dataset.nap = 'startled'
  // The flight alternates, so reverse the easing too for a quick takeoff in either direction.
  const left = target.style.getPropertyValue('--pip-facing') === '1'
  target.style.setProperty('--pip-ease', left ? 'cubic-bezier(.16,.65,.44,1)' : 'cubic-bezier(.56,0,.84,.35)')
}

function finishPipMotion({ animationName, target }: AnimationEvent<HTMLDivElement>) {
  if (!(target instanceof SVGGElement)) return
  const pip = target.ownerSVGElement
  if (pip && animationName === 'pa-startle') {
    if (pip.matches(':hover')) pip.dataset.nap = 'awake'
    else delete pip.dataset.nap
    return
  }
  if (!pip?.hasAttribute('data-walking')) return
  if (animationName === 'pa-look') {
    pip.removeAttribute('data-looking')
  } else if (animationName === 'pa-waddle') {
    // Stop with both feet planted, then skip one or two walks before looking again.
    const skip = Number(pip.dataset.skipLooks ?? 0)
    if (skip > 0) {
      pip.dataset.skipLooks = String(skip - 1)
      return
    }
    pip.dataset.skipLooks = String(1 + Math.floor(Math.random() * 2))
    pip.style.setProperty('--pip-look-time', (1450 + Math.random() * 550) + 'ms')
    pip.setAttribute('data-looking', '')
  }
}

type PipMode = 'welcome' | 'suggestions' | 'chat'

// Measure the visible position before React swaps the content. Only the wrapper
// travels between views, leaving the bird's own flight and gestures running.
class FlyingPip extends Component<{ mode: PipMode }> {
  private anchor = createRef<HTMLSpanElement>()
  private flight?: Animation

  getSnapshotBeforeUpdate(previous: { mode: PipMode }) {
    if (previous.mode === this.props.mode) return null
    return this.anchor.current?.firstElementChild?.getBoundingClientRect() ?? null
  }

  componentDidUpdate(_: unknown, _state: unknown, before: DOMRect | null) {
    const anchor = this.anchor.current
    if (!anchor?.firstElementChild || !before) return
    this.flight?.cancel()
    const desk = anchor.closest('.pa-desk')
    if (desk) desk.scrollTop = 0
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || anchor.closest('.studio.still')) return
    const after = anchor.firstElementChild.getBoundingClientRect()
    if (!after.width || !before.width) return
    // Pip may be well to either side of the wrapper, mid-flight. Scale about
    // its actual center so reversing a transition never moves it sideways.
    const box = anchor.getBoundingClientRect()
    anchor.style.transformOrigin = `${after.left - box.left + after.width / 2}px ${after.top - box.top + after.height / 2}px`
    const dx = before.left - after.left + (before.width - after.width) / 2
    const dy = before.top - after.top + (before.height - after.height) / 2
    const scale = before.width / after.width
    this.flight = anchor.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      { transform: 'none' },
    ], { duration: Math.min(480, 190 + Math.hypot(dx, dy) * 2.5), easing: 'cubic-bezier(.2,.75,.26,1)' })
  }

  componentWillUnmount() { this.flight?.cancel() }

  render() {
    return <span className="pa-glide" ref={this.anchor}><Pip motion="greeting"/></span>
  }
}

export function Welcome({ mode, example }: { mode?: PipMode; example?: boolean }) {
  const { t } = useLanguage()
  return <div className="pa-greeting" onAnimationStart={chooseFlight} onAnimationIteration={chooseFlight}
    onAnimationEnd={finishPipMotion} onPointerOver={startlePip}>
    {mode ? <FlyingPip mode={mode}/> : <Pip motion="greeting"/>}
    {(!mode || mode === 'welcome') && <h1>{example ? t('Yêu cầu mẫu', 'Example prompt')
      : t('Hôm nay bạn muốn làm gì?', 'What would you like to do today?')}</h1>}
  </div>
}

type Actions = { openRecorder: (tool?: 'proposal') => void }

function Shortcuts({ openRecorder }: Actions) {
  const { t, language } = useLanguage()
  const title = t('Xem demo', 'Watch demo')
  const newTab = t('Mở trong tab mới', 'Opens in a new tab')
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (!plainClick(event)) return
    event.preventDefault()
    openRecorder()
  }
  return <>
    <div className="pa-shortcuts pa-demo-first">
      <DemoLink className="pa-demo" description="pa-demo-info">
        <img src={invoice} alt="" width="156" height="108"/>
        <span className="pa-action-copy" id="pa-demo-info">
          <strong>{t('Agent học từ bạn', 'See how an agent learns')}</strong>
          <span>{t('Xem các agent đối soát hóa đơn hoặc theo dõi hợp đồng.', 'Watch our agents reconcile invoices or track contracts.')}</span>
          <span className="pa-action-meta">{t('2 tình huống', '2 examples')} · {newTab}</span>
        </span>
        <b><Play fill="currentColor"/>{title}</b>
      </DemoLink>
      <a className="pa-record" href={'/?view=recorder&lang=' + language} onClick={follow}
        aria-label="Skill Recorder" aria-describedby="pa-recorder-info">
        <img src={recorder} alt="" width="156" height="108"/>
        <span className="pa-action-copy">
          <strong>Skill Recorder</strong>
          <span id="pa-recorder-info">{t('Tạo agent từ thao tác của bạn.', 'Turn your steps into a reusable workflow.')}</span>
          <span className="pa-action-meta">{t('Ghi màn hình hoặc tải video lên', 'Record your screen or upload a video')}</span>
        </span>
        <b className="pa-open">{t('Mở công cụ', 'Open recorder')}<ArrowRight/></b>
        <b className="pa-compact"><MonitorUp/>Skill Recorder</b>
      </a>
    </div>

  </>
}

export function StudioAssistant({ drafts, dark, suggestions, feed, openPrompt, createAgent, ...actions }:
  Actions & { drafts: PromptDrafts; dark: boolean; suggestions: boolean; feed: SuggestionProps; openPrompt: () => void; createAgent:(project:PipRequest)=>void }) {
  const { t } = useLanguage()
  return <section className="pa-shell" data-tab="home" data-theme={dark ? 'dark' : 'light'}
    aria-label={t('Trợ lý', 'Assistant')}>
    <div className="pa-desk">
      <SharedAssistant view={{page:'assistant', section:t('Trang trợ lý', 'Assistant home')}}
        context={t('Trợ lý', 'Assistant')} adopt={() => actions.openRecorder('proposal')}
        hub={{drafts, createAgent, pip:(mode,draft) => <Welcome mode={mode} example={feed.sample && !!draft &&
            (feed.tasks.some(item=>item.prompt===draft) || feed.review?.analysis.suggestions.some(item=>item.prompt===draft))}/>,
          shortcuts:<Shortcuts {...actions}/>, tools:null, recent:null,
          suggestions: suggestions ? (compose, busy) =>
            <Suggestions {...feed} busy={busy}
              automate={prompt => { if (compose(prompt)) openPrompt() }} /> : undefined}}/>
    </div>
  </section>
}
