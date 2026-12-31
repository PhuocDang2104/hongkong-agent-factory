import { getBezierPath, Position, useStore, useViewport, ViewportPortal, type Edge, type XYPosition } from '@xyflow/react'
import { AlignHorizontalSpaceAround, Cable, CornerUpLeft, Hand, MousePointer2, Pencil, Spline, Trash2, Unlink2 } from 'lucide-react'
import { useLanguage } from './language'
import type { Block } from './pipeline'
import { bypass, endPort, portPosition, type Port } from './workflowConnections'
import type { Wiring } from './useWiring'
import './workflow-tools.css'

export function WorkflowTools({wiring, blocked, tidy}: {
  wiring: Wiring; blocked: boolean; tidy: () => void
}) {
  const {t} = useLanguage()
  const items = [
    ['select', MousePointer2, t('Chọn', 'Select'), 'V'],
    ['hand', Hand, t('Di chuyển khung nhìn', 'Pan'), 'H'],
    ['connect', Spline, t('Nối', 'Connect'), 'C'],
  ] as const
  const arrange = t('Sắp xếp các bước', 'Tidy up')
  return <>
    {items.map(([id, Icon, name, key]) =>
      <button key={id} type="button" aria-pressed={wiring.tool === id}
        data-tip={name + '  ·  ' + key} aria-label={name} aria-keyshortcuts={key}
        disabled={id === 'connect' && blocked}
        onClick={() => wiring.switchTool(wiring.tool === id ? 'select' : id)}>
        <Icon/>{id === 'connect' && <span>{name}</span>}
      </button>)}
    <i/>
    <button type="button" aria-label={arrange} data-tip={arrange} disabled={blocked} onClick={tidy}>
      <AlignHorizontalSpaceAround/>
    </button>
    <i/>
  </>
}

function anchor(nodes: Block[], port: Port) {
  const node = nodes.find(n => n.id === port.id)
  if (!node) return
  const side = port.handle === 'model' ? Position.Bottom : port.handle === 'out'
    ? node.sourcePosition ?? Position.Right : node.targetPosition ?? Position.Left
  return {...portPosition(node, port.handle), side}
}

function connection(nodes: Block[], edge: Edge) {
  const route = bypass(nodes,edge.source,edge.target)
  if (route) return route
  const a = anchor(nodes, { id:edge.source, handle:'out' })
  const b = anchor(nodes, endPort(edge, nodes))
  if (!a || !b) return
  const [,x,y] = getBezierPath({sourceX:a.x, sourceY:a.y, sourcePosition:a.side,
    targetX:b.x, targetY:b.y, targetPosition:b.side})
  return { x, y }
}

function preview(nodes: Block[], {link, tip}: Wiring) {
  if (!link || !tip) return
  const from = anchor(nodes, link.fixed)
  const to = tip.target && anchor(nodes, tip.target)
  if (!from) return
  const opposite = {top:Position.Bottom, bottom:Position.Top, left:Position.Right, right:Position.Left}
  const {x,y} = to ?? tip.point
  const route = tip.target && (link.fixed.handle === 'out' ? bypass(nodes,link.fixed.id,tip.target.id)
    : bypass(nodes,tip.target.id,link.fixed.id))
  const [path] = getBezierPath({sourceX:from.x, sourceY:from.y, sourcePosition:from.side,
    targetX:x, targetY:y, targetPosition:to?.side ?? opposite[from.side]})
  return <g className={tip.detach || tip.invalid ? 'unlink-preview' : ''}>
    <path d={route?.path ?? path} stroke="currentColor" fill="none" vectorEffect="non-scaling-stroke"
      strokeWidth={2.5} strokeDasharray={to ? undefined : '6 5'} strokeLinecap="round"/>
    <circle cx={x} cy={y} r={5} fill="currentColor" stroke="var(--surface)" strokeWidth={2}/>
  </g>
}

type OverlayProps = {
  wiring: Wiring
  blocked: boolean
  showSkills: boolean
  nodes: Block[]
  guides?: Partial<XYPosition>
  node?: Block
  inspect: () => void
  remove: () => void
  undo?: () => void
}

// The path and alignment lines move with the board. Context actions stay
// finger-sized and within the viewport even for a zoomed-out workflow.
export function WorkflowOverlay({wiring, nodes, node, guides, inspect, remove, undo, blocked, showSkills}: OverlayProps) {
  const {t} = useLanguage()
  const {x, y, zoom} = useViewport()
  const width = useStore(state => state.width)
  const {link, selected, tip, hand, tool, justDetached} = wiring
  const pos = selected ? connection(nodes, selected) : node && {
    x:node.position.x + (node.measured?.width ?? 82) / 2, y:node.position.y,
  }
  const menu = pos && !link && !guides && !hand
  const vertical = nodes[0]?.sourcePosition === Position.Bottom
  const center = pos ? Math.max(Math.min(125,width/2), Math.min(width-125, x + pos.x*zoom)) : 0
  let top = pos ? y + pos.y*zoom - (selected ? vertical ? 22 : 61 : 57) : 0
  // On diagonal and short links the middle of the curve can sit next to a
  // port. Keep the entire endpoint available for dragging.
  if (selected && !vertical) for (const tile of nodes) {
    const left = x + tile.position.x*zoom, upper = y + tile.position.y*zoom
    if (left > center+132 || left + (tile.measured?.width ?? 82)*zoom < center-132) continue
    if (top+49 >= upper && top <= upper+(tile.measured?.height ?? 82)*zoom+6) top = upper - 63
  }
  const help = tip?.detach ? t('Thả để ngắt kết nối', 'Release to disconnect')
    : link && !wiring.candidates.size ? t('Không còn bước nào phù hợp để nối.', 'No compatible steps available.')
    : tip?.invalid ? t('Chọn một bước được tô sáng', 'Choose a highlighted step')
    : link ? (tip?.target ? t('Thả hoặc bấm để nối', 'Release or click to connect')
      : link.fixed.handle === 'out' ? t('Chọn bước nhận dữ liệu', 'Choose a destination')
      : t('Chọn bước gửi dữ liệu', 'Choose a source'))
    : tool === 'connect' ? t('Chọn hai bước để nối', 'Select two steps to connect')
    : hand ? t('Kéo để di chuyển khung nhìn', 'Drag to pan the canvas')
    : selected ? t('Kéo đầu dây sang bước khác hoặc thả vào chỗ trống để ngắt', 'Drag either end to reconnect, or drop on empty space to disconnect')
    : guides ? t('Giữ Alt để kéo tự do', 'Hold Alt to move freely')
    : showSkills ? t('Kỹ năng mới sẽ đứng riêng cho đến khi bạn nối dây', 'New skills stay separate until you connect them')
    : node && wiring.ports(node).every(port => port.state === 'empty')
      ? t('Chưa kết nối · Kéo từ dấu + hoặc bấm Nối', 'Not connected · Drag from + or click Connect')
    : t('Kéo từ chấm tròn để nối · Bấm vào dây để sửa', 'Drag a dot to connect · Click a line to edit')
  return <>
    {(link || guides) && <ViewportPortal>
      <svg className="wire-preview" aria-hidden="true">
        {preview(nodes, wiring)}
        {guides?.x !== undefined && <line x1={guides.x} x2={guides.x} y1={-y/zoom} y2={10000-y/zoom}/>}
        {guides?.y !== undefined && <line y1={guides.y} y2={guides.y} x1={-x/zoom} x2={10000-x/zoom}/>}
      </svg>
    </ViewportPortal>}
    {menu && <div className="wire-menu nopan nodrag" role="group"
      aria-label={selected ? t('Sửa kết nối','Edit connection') : t('Sửa bước','Edit step')}
      style={{left:center, top:'clamp(9px, '+top+'px, 100% - 64px)'}}>
      {selected ? <>
        <button onClick={wiring.reconnect}><Spline/>{t('Nối lại','Reconnect')}</button>
        <i/>
        <button className="wire-delete" onClick={() => wiring.disconnect(selected.id)} aria-keyshortcuts="Delete Backspace">
          <Unlink2/>{t('Ngắt kết nối','Disconnect')}
        </button>
      </> : node && <>
        <button onClick={inspect}><Pencil/>{t('Chỉnh sửa','Edit')}</button>
        <button onClick={() => wiring.tapNode(node.id)}><Cable/>{t('Nối','Connect')}</button>
        <i/>
        <button className="wire-delete" aria-label={t('Xóa kỹ năng','Remove skill')} title={t('Xóa kỹ năng','Remove skill')} onClick={remove}><Trash2/></button>
      </>}
    </div>}
    {!blocked && <div className="wire-help nopan nodrag" role="status" data-active={!!link || tool !== 'select' || !!selected}
      data-warn={!!(tip?.detach || tip?.invalid)}>
      {justDetached && undo && !link && !selected && !node && !guides && tool === 'select'
        ? <div className="wire-undo"><Unlink2/>{t('Đã ngắt kết nối','Disconnected')}
          <button onClick={undo}><CornerUpLeft/>{t('Hoàn tác','Undo')}</button></div>
        : <><span>{help}</span>{(link || tool !== 'select') && <button onClick={wiring.clear} aria-label={t('Hủy','Cancel')}>Esc</button>}</>}
    </div>}
  </>
}
