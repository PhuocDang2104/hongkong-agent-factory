import { useEffect, useRef, useState } from 'react'
import {
  Expand,
  Shrink,
  Building2,
  Layers,
  MapPin,
  RotateCw,
  RotateCcw,
  Maximize,
  Minus,
  Plus,
  ScanSearch,
  PanelLeft,
  PanelRight,
  SunMoon,
} from 'lucide-react'
import { installed } from '#registry'
import { useApp } from '@/app/providers'
import { Icon } from '@/shared/ui'
import { useText, useLabel } from '@/shared/i18n'
import type { Case, View } from '@/shared/api/client'
import { createScene } from './renderers/factory'
import { home, type OfficeRenderer, type Options } from './renderers/OfficeRenderer'
import { ListOffice } from './renderers/list/ListOffice'
import type { Projection } from './projectRun'

type Props = {
  data: Projection
  run: string
  desk: string
  select: (id: string) => void
  current?: Case
  open: (c: Case) => void
  showRoster: () => void
  chat: () => void
}
export function OfficePanel({ data, run, desk, select, current, open, showRoster, chat }: Props) {
  const { prefs, config, save } = useApp(),
    t = useText(),
    label = useLabel()
  const { view, theme, motion } = prefs
  const ref = useRef<HTMLDivElement>(null),
    renderer = useRef<OfficeRenderer | null>(null)
  const chosen = useRef(select)
  chosen.current = select
  const camera = useRef({ ...home, zoom: prefs.zoom })
  useEffect(() => {
    camera.current.zoom = prefs.zoom
  }, [prefs.zoom])
  const [full, setFull] = useState(false)
  useEffect(() => {
    function sync() {
      setFull(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const [query, filter] = useState('')
  const [error, setError] = useState(''),
    [building, setBuilding] = useState(false),
    [light, setLight] = useState<Options['light']>('day')
  const desks = data.desks.map((d, i) => ({
    ...d,
    label:
      d.label +
      ' · ' +
      (d.count && i === 3
        ? d.count + ' ' + t('pending', '待覆核')
        : [t('Intake', '收件'), t('Verify', '核實'), t('Draft', '草擬'), t('Review', '覆核')][i]),
  }))
  const latest = useRef({ desks, desk })
  latest.current = { desks, desk }
  const overview = useRef(false)
  overview.current = view === 'three' && building
  useEffect(() => {
    renderer.current?.overview?.(overview.current)
  }, [building, view])
  useEffect(() => {
    setBuilding(false)
  }, [desk, view])
  useEffect(() => {
    if (!ref.current || view === 'list') return
    let live = true
    function error() {
      if (!live) return
      setError(view === 'three' ? '3D unavailable · Pixel' : t('Scene unavailable', '場景暫不可用'))
      if (view === 'three') save({ view: 'pixel' })
      else if (theme !== 'harbour-day') save({ theme: 'harbour-day' })
      else save({ view: 'list' })
    }
    createScene(view, {
      motion,
      theme,
      light,
      camera: camera.current,
      error,
      building: overview.current,
      enter: view === 'three' ? () => setBuilding(false) : undefined,
    })
      .then((scene) => {
        if (!live) return
        renderer.current = scene
        scene.overview?.(overview.current)
        scene.mount(ref.current!, (id) => chosen.current(id))
        scene.render(latest.current.desks, latest.current.desk)
      })
      .catch(error)
    return () => {
      live = false
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [view, theme, motion, light])
  useEffect(() => {
    renderer.current?.render(desks, desk)
  }, [data, desk, t])
  const modes: View[] = installed && config.three_enabled ? ['pixel', 'three', 'list'] : ['pixel', 'list']
  const handoff =
    current?.state === 'WAITING_APPROVAL' &&
    data.events.findLast((e) => e.kind === 'handoff.created' && e.data.approval_id === current.approval_id)
  return (
    <>
      <div className="toolbar">
        <span className="compact-only">
          <Icon label={t('Agents', '代理')} onClick={showRoster}>
            <PanelLeft />
          </Icon>
        </span>
        <strong>{view === 'list' ? t('Case list', '個案清單') : t('Agent office', '代理辦公室')}</strong>
        {view === 'three' && <small className="floor">/ {t('Central', '中環')}</small>}
        <span className="spacer" />
        <div className="tabs">
          {modes.map((v) => (
            <button
              key={v}
              className={v === 'three' ? 'desktop' : ''}
              aria-pressed={view === v}
              onClick={() => {
                setError('')
                save({ view: v })
              }}
            >
              {v === 'three' ? '3D' : v === 'list' ? t('List', '清單') : 'Pixel'}
            </button>
          ))}
        </div>
        {view !== 'list' && (
          <div className="row controls">
            {view === 'three' && (
              <Icon
                label={t('Day, light or dusk', '白天、輕量或黃昏')}
                onClick={() => setLight(light === 'dusk' ? 'day' : light === 'day' ? 'lite' : 'dusk')}
              >
                <SunMoon />
              </Icon>
            )}
            <Icon label={t('Zoom out', '縮小')} onClick={() => renderer.current?.move('out')}>
              <Minus />
            </Icon>
            <Icon label={t('Zoom in', '放大')} onClick={() => renderer.current?.move('in')}>
              <Plus />
            </Icon>
            <Icon label={t('Fit', '全景')} onClick={() => renderer.current?.move('fit')}>
              <Maximize />
            </Icon>
            <Icon
              label={t('Focus desk', '聚焦工作台')}
              disabled={!desk}
              onClick={() => {
                setBuilding(false)
                renderer.current?.overview?.(false)
                renderer.current?.move('focus')
              }}
            >
              <ScanSearch />
            </Icon>
          </div>
        )}
        <span className="tablet-only">
          <Icon label={t('Assistant', '助理')} onClick={chat}>
            <PanelRight />
          </Icon>
        </span>
      </div>
      {view === 'list' ? (
        <ListOffice rows={data.rows} run={run} open={open} search={query} set={filter} />
      ) : (
        <div className={'scene ' + view}>
          <div ref={ref} className="canvas" />
          {view === 'three' && (
            <>
              <div className="scene-tools levels" role="group" aria-label={t('Camera view', '鏡頭視角')}>
                <button aria-pressed={building} onClick={() => setBuilding(true)}>
                  <Building2 /> {t('Building', '大樓')}
                </button>
                <button aria-pressed={!building} onClick={() => setBuilding(false)}>
                  <Layers /> {t('Floor 11', '十一樓')}
                </button>
              </div>
              <div className="scene-tools orbit">
                <Icon label={t('Rotate left', '向左旋轉')} onClick={() => renderer.current?.turn?.(-30)}>
                  <RotateCcw />
                </Icon>
                <Icon label={t('Rotate right', '向右旋轉')} onClick={() => renderer.current?.turn?.(30)}>
                  <RotateCw />
                </Icon>
                {document.fullscreenEnabled && (
                  <Icon
                    label={full ? t('Exit full screen', '離開全螢幕') : t('Full screen', '全螢幕')}
                    onClick={() => {
                      const change = full
                        ? document.exitFullscreen()
                        : ref.current?.parentElement?.requestFullscreen()
                      change?.catch(() => setError(t('Full screen unavailable', '無法使用全螢幕')))
                    }}
                  >
                    {full ? <Shrink /> : <Expand />}
                  </Icon>
                )}
              </div>
              {building && (
                <div className="scene-tools location">
                  <MapPin /> {t('Central · Hong Kong', '香港 · 中環')}
                </div>
              )}
            </>
          )}
          {error && (
            <button className="toast" onClick={() => setError('')}>
              {error}
            </button>
          )}
          {!full && !overview.current && current && handoff && (
            <button className="handoff" onClick={() => open(current)} title={label(handoff.kind)}>
              <span>
                {t('Draft', '草稿')} · v{current.case_version}
              </span>
            </button>
          )}
        </div>
      )}
    </>
  )
}
