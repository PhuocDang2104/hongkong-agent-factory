import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { X, ArrowLeft } from 'lucide-react'
import { useText } from '../i18n'
export function Icon({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" title={label} aria-label={label} className="icon" {...props}>
      {children}
    </button>
  )
}
export function Head({ title, back, children }: { title: string; back: () => void; children?: ReactNode }) {
  const t = useText()
  return (
    <div className="panel-head">
      <Icon label={t('Back', '返回')} onClick={back}>
        <ArrowLeft />
      </Icon>
      <strong>{title}</strong>
      <span className="spacer" />
      {children}
      <Icon label={t('Close', '關閉')} onClick={back}>
        <X />
      </Icon>
    </div>
  )
}
export function Avatar({ desk }: { desk: string }) {
  const i = ['desk.cam', 'desk.muc', 'desk.bong', 'desk.com'].indexOf(desk)
  return (
    <span className={'avatar animal' + i}>
      <span style={{ backgroundPosition: '0 ' + (-i * 48 - 1) + 'px' }} />
    </span>
  )
}
export function Notice({ error, retry }: { error: string; retry?: () => void }) {
  const t = useText()
  return (
    <div role="alert" className="notice">
      {error}
      {retry && <button onClick={retry}>{t('Retry', '重試')}</button>}
    </div>
  )
}
export function Source({ path, children }: { path: string; children: ReactNode }) {
  return (
    <a className="source" target="_blank" rel="noreferrer" href={'/api/v1' + path}>
      {children} ↗
    </a>
  )
}
