import { Pause, Play, RotateCcw } from 'lucide-react'
import { useLanguage } from '../language'
import type { useDemoClock } from './useDemoClock'

export function DemoControl({done, playing, toggle}: ReturnType<typeof useDemoClock>) {
  const {t} = useLanguage()
  const label = done ? t('Xem lại ví dụ','Replay example') : playing ? t('Tạm dừng ví dụ','Pause example') : t('Phát ví dụ','Play example')
  return <button type="button" className="cp-control" onClick={toggle} aria-label={label} title={label}>
    {done ? <RotateCcw/> : playing ? <Pause/> : <Play/>}
  </button>
}
