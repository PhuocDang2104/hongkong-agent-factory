import type { ComponentPropsWithRef, ReactNode } from 'react'
import { Background, useStore } from '@xyflow/react'
import { ChevronLeft, CirclePlay, Maximize, Minus, Plus, RotateCcw, Shapes, Sparkles } from 'lucide-react'
import { HistoryControls, type CanvasHistory } from './CanvasActions'
import { useLanguage } from './language'
import { paQueryEnabled } from './deployment'
import { Pip } from './recorder/workspace/Pip'

export type WorkflowBack = { label: string; short: string; go: () => void }

export function WorkflowGrid() {
  const zoom = useStore(state => state.transform[2])
  // Keep dots on the same grid, skipping alternate rows and columns as the view shrinks.
  const gap = zoom < 0.3 ? 88 : zoom < 0.6 ? 44 : 22
  // React Flow multiplies the supplied diameter by zoom.
  const diameter = Math.max(1.2, 1.8 * Math.sqrt(zoom))
  return <Background gap={gap} size={diameter / zoom} color="var(--flow-dot)" />
}

type Toolbar = CanvasHistory & {
  back: WorkflowBack
  status: ReactNode
  reset?: () => void
  addSkill?: () => void
  openQuery?: () => void
}

type Controls = {
  tools?: ReactNode
  zoom?: number
  resetZoom?: () => void
  heading?: string
  nodes: number
  edges: number
  zoomOut?: () => void
  zoomIn?: () => void
  fit: () => void
  run?: () => void
  runLabel?: string
}

type LayoutProps = {
  toolbar: Toolbar
  controls: Controls
  stage?: ComponentPropsWithRef<'div'>
  canvas: ReactNode
  children?: ReactNode
}

export function WorkflowLayout({ toolbar, controls, stage, canvas, children }: LayoutProps) {
  const { t } = useLanguage()
  const back = toolbar.back
  const reset = t('Đặt lại bản nháp', 'Reset draft')
  const assistant = paQueryEnabled?t('Chat với Pip','Chat with Pip'):t('Trợ lý workflow', 'Workflow assistant')
  const run = <button className="flow-run" disabled={!controls.run} onClick={controls.run}>
    <CirclePlay />{controls.runLabel ?? t('Chạy', 'Run')}
  </button>
  return (
    <>
      <div className="flow-bar">
        <button className="flow-back" onClick={back.go} aria-label={back.label} title={back.label}>
          <ChevronLeft /><span>{back.label}</span><span className="flow-back-short">{back.short}</span>
        </button>
        <span className="flow-saved" role="status">{toolbar.status}</span>
        <span className="flex" />
        <HistoryControls undo={toolbar.undo} redo={toolbar.redo} />
        <button aria-label={reset} title={reset} disabled={!toolbar.reset} onClick={toolbar.reset}>
          <RotateCcw />
        </button>
        <button className="flow-action" disabled={!toolbar.addSkill} onClick={toolbar.addSkill}>
          <Shapes />{t('Thêm kỹ năng', 'Add skill')}
        </button>
        {toolbar.openQuery && (
          <button className="flow-chat-toggle" title={assistant} aria-label={assistant} onClick={toolbar.openQuery}>
            {paQueryEnabled?<Pip motion="idle"/>:<Sparkles />}<span>{paQueryEnabled?'Pip':t('Trợ lý workflow', 'Workflow Assistant')}</span>
          </button>
        )}
      </div>
      <div className="flow-layout">
        <div className="flow-stage" {...stage}>
          {canvas}
          <div className="flow-hint">
            <i />
            {controls.heading && <strong>{controls.heading}</strong>}
            {controls.nodes} {t('bước ·', controls.nodes === 1 ? 'node ·' : 'nodes ·')} {controls.edges} {t('kết nối', controls.edges === 1 ? 'connection' : 'connections')}
          </div>
          <div className="flow-zoom">
            <button aria-label={t('Thu nhỏ workflow', 'Zoom out workflow')} disabled={!controls.zoomOut} onClick={controls.zoomOut}>
              <Minus />
            </button>
            {controls.resetZoom && <button className="flow-scale" onClick={controls.resetZoom}
              title={t('Về 100%', 'Reset to 100%')}>{Math.round((controls.zoom ?? 1) * 100)}%</button>}
            <button aria-label={t('Phóng to workflow', 'Zoom in workflow')} disabled={!controls.zoomIn} onClick={controls.zoomIn}>
              <Plus />
            </button>
            <button aria-label={t('Xem toàn bộ workflow', 'Fit workflow')} onClick={controls.fit}>
              <Maximize />
            </button>
          </div>
          {controls.tools ? <div role="group" aria-label={t('Công cụ canvas','Canvas tools')} className="flow-tools">
            {controls.tools}{run}
          </div> : run}
        </div>
        {children}
      </div>
    </>
  )
}
