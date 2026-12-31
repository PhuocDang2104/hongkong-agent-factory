import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { cutout, outline, place, type Box, type Size, type TourStop } from './place'
import './tour.css'

type Step = {
  id: TourStop
  target: string
  title: string
  text: string
  open?: () => void
  // What pressing the lit control does to the tour. The control itself always works.
  press: 'next' | 'stay' | 'end'
}
type Props = {
  // Opens the message box in Assistant, and a sample agent on Canvas when there is one.
  assistant: (message: boolean) => void
  sample?: { id: string; selected: boolean; open: () => void }
  close: (startTask: boolean) => void
}
type Frame = { view: Size; lit?: Box; card: { left: number; top: number } }

const controls = 'button:enabled, textarea:enabled, input:enabled, a[href]'

export function FactoryTour({ assistant, sample, close }: Props) {
  const { t } = useLanguage()
  const steps: Step[] = [
    { id: 'assistant', target: '.rail [data-page="Assistant"]', press: 'next',
      title: t('Bắt đầu ở Trợ lý', 'Start with Assistant'),
      text: t('Pip ở đây để tạo agent cho bạn. Bấm Trợ lý để mở.', 'Pip is here to build agents for you. Press Assistant to open it.') },
    { id: 'message', target: '.work-window .pip-chat-compose form', press: 'end', open: () => assistant(true),
      title: t('Viết việc bạn muốn giao', 'Describe the task'),
      text: t('Kể như nhắn cho đồng nghiệp. Thiếu thông tin thì Pip hỏi lại, rồi bạn xem yêu cầu trước khi tạo agent.',
        'Write it as you would to a colleague. Pip asks if something is missing, and you review the brief before the agent is created.') },
    { id: 'suggestions', target: '.pa-suggest-mode', press: 'stay', open: () => assistant(false),
      title: t('Chưa biết giao việc gì?', 'Not sure what to hand over?'),
      text: t('Gợi ý chủ động cho bạn xem những việc lặp lại mà agent có thể làm thay.',
        'Proactive Suggestions shows repeated work an agent could take over.') },
    ...(sample ? [{ id: 'run', target: sample.selected ? '.work-window .flow-run' : '', press: 'next', open: sample.selected ? undefined : sample.open,
      title: t('Xem các bước rồi bấm Chạy', 'Check the steps, then press Run'),
      text: t('Đây là agent mẫu trên Canvas. Mỗi ô là một bước. Kết quả nằm trong Hoạt động.',
        'This is a sample agent on Canvas. Each tile is one step. Results appear in Activity.') } satisfies Step] : []),
    { id: 'agents', target: '.rail [data-page="Agents"]', press: 'end',
      title: t('Agent của bạn nằm ở đây', 'Find your agents here'),
      text: t('Mở lại bất cứ lúc nào để chạy, sửa hoặc đặt lịch trong Cài đặt agent.',
        'Come back any time to run or edit one, or set a schedule in Agent settings.') },
  ]
  const [stop, setStop] = useState<TourStop>(() => history.state?.factoryTour ?? 'assistant')
  const [ready, setReady] = useState(false)
  const [frame, setFrame] = useState<Frame>()
  const card = useRef<HTMLElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const at = stop === 'run' && !sample ? steps.length - 1 : Math.max(0, steps.findIndex(step => step.id === stop))
  const setAt = (index: number) => setStop(steps[index].id)
  const step = steps[at]
  const last = at === steps.length - 1
  function dismiss() {
    // After navigating away from Settings the opener is gone. Resume at the lit control.
    const target = lit(step.target)
    const resume = document.querySelector<HTMLButtonElement>('[data-tour-replay]') ??
      (target?.matches(controls) ? target : target?.querySelector<HTMLElement>('textarea:enabled')) ??
      lit('.rail [data-page="Assistant"]')
    close(false)
    resume?.focus()
  }
  const leave = (startTask = false) => {
    if (!startTask) lit(step.target)?.querySelector<HTMLElement>('textarea')?.focus()
    close(startTask)
  }
  // Only the current history entry remembers an unfinished stop. A copied URL has no marker.
  useLayoutEffect(() => {
    history.replaceState({ ...history.state, factoryTour: step.id }, '')
    step.open?.()
  }, [step.id, step.id === 'run' ? sample?.id : undefined, step.target])

  useEffect(() => {
    let flown = 0
    const timer = window.setInterval(() => {
      // The loading screen and other dialogs come first, then the flight into the 3D office.
      // A computer without a graphics card can take half a minute to land, so 15 seconds is enough.
      if (document.querySelector('dialog:modal')) return
      if (flying() && ++flown < 60) return
      clearInterval(timer)
      setReady(true)
    }, 250)
    return () => clearInterval(timer)
  }, [])

  const target = step.target
  useLayoutEffect(() => {
    if (!ready) return
    let raf = 0, shown = '', found = false
    const measure = () => {
      raf = requestAnimationFrame(measure)
      if (!card.current) return
      const node = lit(target)
      if (node && !found) {
        found = true
        node.scrollIntoView({ block: 'nearest' })
        // A page opened by this step may have focused its own field.
        next.current?.focus({ preventScroll: true })
      }
      const view = { width: innerWidth, height: innerHeight }
      const area = node ? outline(node.getBoundingClientRect(), view) : undefined
      const spot = place(area, { width: card.current.offsetWidth, height: card.current.offsetHeight }, view)
      const value = JSON.stringify([view, area, spot])
      if (value === shown) return
      shown = value
      setFrame({ view, lit: area, card: spot })
    }
    measure()
    next.current?.focus({ preventScroll: true })
    return () => cancelAnimationFrame(raf)
  }, [ready, target])

  useEffect(() => {
    if (!ready) return
    const within = (event: Event) => event.target instanceof Node && !!lit(step.target)?.contains(event.target)
    const press = (event: Event) => {
      if (!within(event)) return
      if (step.press === 'next') setAt(at + 1)
      else if (step.press === 'end') leave()
    }
    const type = (event: Event) => { if (step.press === 'end' && within(event)) leave() }
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('dialog:modal')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        dismiss()
      } else if (event.key === 'Tab') {
        const node = lit(step.target)
        const stops = [...card.current?.querySelectorAll<HTMLElement>('button') ?? [],
          ...(node?.matches(controls) ? [node] : node?.querySelectorAll<HTMLElement>(controls) ?? [])]
          .filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0)
        const from = stops.indexOf(document.activeElement as HTMLElement)
        event.preventDefault()
        stops.at(event.shiftKey ? (from < 0 ? -1 : from - 1) : (from + 1) % stops.length)?.focus()
      }
    }
    document.addEventListener('click', press)
    document.addEventListener('input', type)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('click', press)
      document.removeEventListener('input', type)
      document.removeEventListener('keydown', key, true)
    }
  })

  if (!ready) return null
  return <div className="factory-tour" data-placed={!!frame} data-lit={!!frame?.lit}>
    <div className="tour-shade" style={frame && { clipPath: cutout(frame.view, frame.lit) }} />
    {frame?.lit && <div className="tour-ring" style={frame.lit} />}
    <section ref={card} className="tour-card" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text" style={frame?.card}>
      <div className="tour-top">
        <Pip motion="idle" />
        <small aria-label={t(`Bước ${at + 1} trên ${steps.length}`, `Step ${at + 1} of ${steps.length}`)}>{at + 1}/{steps.length}</small>
        <button className="tour-skip" onClick={dismiss}>{last ? t('Đóng', 'Close') : t('Bỏ qua', 'Skip')}</button>
      </div>
      <h2 id="tour-title">{step.title}</h2>
      <p id="tour-text">{step.text}</p>
      <div className="tour-actions">
        {at > 0 && <button onClick={() => setAt(at - 1)}>{t('Quay lại', 'Back')}</button>}
        <button key={at} ref={next} className="tour-next" aria-describedby="tour-title tour-text"
          onClick={() => last ? leave(true) : setAt(at + 1)}>
          {last ? t('Giao việc đầu tiên', 'Give your first task') : t('Tiếp', 'Next')}
        </button>
      </div>
    </section>
  </div>
}

function flying() {
  const scene = document.querySelector<HTMLElement>('.scene-shell:not([hidden]) .world canvas')
  return !!scene && scene.dataset.cameraMotion !== 'off'
}

function lit(selector: string) {
  return selector ? document.querySelector<HTMLElement>(selector) : null
}
