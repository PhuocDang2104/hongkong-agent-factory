import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Check, MousePointer2, UserRound } from 'lucide-react'
import { RequestBoard } from './RequestBoard'
import { Pip } from '../recorder/workspace/Pip'
import { useLanguage } from '../language'
import { requests } from './requests'
import { useDemoClock } from './useDemoClock'
import { DemoControl } from './DemoControl'
import { MirrorDemo } from './MirrorDemo'
import './copy-demo.css'

export type Tool = 'mirror' | 'recorder'
const demoRows = [...requests]
const handoff = 2950
const replay = handoff + 1250
const cycle = 1760
const end = replay + cycle * (requests.length - 1) + 360

// Follow rendered cell positions even when the small-screen sheet hides columns.
function anchors(board: HTMLElement) {
  const base = board.getBoundingClientRect()
  const points = (selector: string) => [...board.querySelectorAll(selector)].map(node => {
    const box = node.getBoundingClientRect()
    return { x: box.left - base.left + box.width * .72, y: box.top - base.top + box.height * .74 }
  })
  return { from: points('.rq-bubble span'), item: points('tbody td:first-of-type'), quantity: points('tbody td:last-of-type') }
}

export function CopyDemo({tool}: {tool: Tool}) {
  return tool === 'mirror' ? <MirrorDemo/> : <RecorderDemo/>
}

function RecorderDemo() {
  const {t} = useLanguage()
  const clock = useDemoClock(end)
  const {time, done, playing} = clock
  const board = useRef<HTMLDivElement>(null)
  const [points, measure] = useState<ReturnType<typeof anchors>>()
  useLayoutEffect(() => {
    const el = board.current!
    const observer = new ResizeObserver(() => measure(anchors(el)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const person = time < handoff
  const recap = !person && time < replay
  const row = time < replay ? 0 : Math.min(requests.length - 1, 1 + Math.floor((time - replay) / cycle))
  const ms = time < replay ? time : (time - replay - (row - 1) * cycle) * 1.6
  const {message, item, quantity} = requests[row]
  const typed = Math.max(0, Math.floor((ms - 1170) / 94))
  const committed = ms >= 2400
  const filled = row + Number(committed)
  const entry = ms >= 1110 && !committed ? {
    item: item.slice(0, typed), quantity: ms >= 2210 ? String(quantity) : '',
    column: ms < 2050 ? 'item' as const : 'quantity' as const,
  } : undefined
  const step = ms < 520 ? 0 : ms < 1150 ? 1 : ms < 2050 ? 2 : committed ? 4 : 3
  const pos = !points ? undefined : ms < 720 ? points.from[row] : ms < 1890 ? points.item[row] : points.quantity[row]
  const labels = [t('Sao chép','Copy'), t('Chọn ô','Select cell'), t('Mặt hàng','Item'), t('Số lượng','Qty')]
  const line = person ? t('Tôi nhập yêu cầu đầu tiên vào Excel. Pip quan sát các bước.','I’ll enter the first Teams request in Excel while Pip watches.')
    : recap ? t('Mỗi yêu cầu một dòng. Đến lượt mình làm thử.','One row per request. Let me try the next one.')
    : done ? t('Mình đã nhập 3 yêu cầu còn lại theo mẫu của bạn.','I followed your example and filled the next three rows.')
    : t('Mình nhập mặt hàng rồi đến số lượng, giống như bạn.','I’ll enter the item first and the quantity next, just like you.')

  return <div className="cp-story">
    <div className="cp-note" role="status" aria-atomic="true">
      {person ? <i className="cp-human"><UserRound/></i> : <Pip motion={playing ? 'working' : 'idle'}/>}
      <span key={line}><b>{person ? t('Bạn','You') : 'Pip'}</b> · {line}</span>
    </div>
    <div className="cp-demo" data-demo="recorder" data-playing={playing} data-complete={done} data-trial={!person}
      style={{'--copy-progress':time/end*100+'%'} as CSSProperties}>
      <div className="cp-desks" aria-hidden="true" ref={board}>
        <RequestBoard rows={demoRows} active={ms >= 370 ? row : -1} filled={filled}
          entry={entry} selecting={committed} motion={playing && !clock.still}/>
        {recap && <div className="cp-handoff"><Pip motion="working"/>{t('Đến lượt Pip','Pip takes over')}</div>}
        {pos && !done && !recap && <div className="cp-cursor" data-press={ms>=370 && ms<510 || ms>=1070 && ms<1210}
          style={{left:pos.x,top:pos.y}}>
          {ms >= 510 && ms < 1100 && <span className="cp-payload">{message}</span>}
          {person ? <MousePointer2/> : <Pip motion={playing ? 'working' : 'idle'}/>}
        </div>}
      </div>
      <div className="cp-log">
        {person ? <div className="cp-steps">{labels.map((label,i)=><span key={label} data-saved={step>i}>
          {step>i ? <Check/> : <i/>}{label}
        </span>)}</div> : <span className="cp-result"><Check/>{recap ? t('Đã học thao tác','Pattern learned') :
          done ? t('Đã nhập 4 yêu cầu','4 requests logged') : t('Đang nhập dòng ','Filling row ')+(row+2)+' · '+message}</span>}
        <DemoControl {...clock}/>
      </div>
    </div>
  </div>
}
