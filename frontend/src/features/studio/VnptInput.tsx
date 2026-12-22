import { useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronRight, ExternalLink, ScanText, Video, X } from 'lucide-react'
import './vnpt-input.css'
import { dismissDialog } from './factoryMotion'
import { privateWorkspace } from './deployment'

const services = {
  stt: {
    name: 'SmartVoice',
    label: 'Audio to text · STT / ASR',
    types: { wav: 'audio/wav', mp3: 'audio/mpeg' },
    Icon: AudioLines,
  },
  ocr: {
    name: 'SmartReader',
    label: 'Document to text · OCR',
    types: { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' },
    Icon: ScanText,
  },
}
type Service = keyof typeof services
type InputProps = { draft: string; close: (value?: string) => void }
const messages: Record<number, string> = {
  413: 'Choose a smaller file under 10 MB.',
  415: 'The file format is not supported.',
  422: 'No text found. Try a clearer sample.',
  429: 'The demo has reached its recognition limit.',
  504: 'Recognition timed out. Try a shorter sample.',
}

function gateway(path: string, signal: AbortSignal, init?: RequestInit) {
  return fetch('/api/vnpt/' + path, {
    mode: 'same-origin', redirect: 'error', cache: 'no-store', signal, ...init,
  })
}

export function VnptInput({ draft, close }: InputProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const upload = useRef<AbortController | null>(null)
  const [enabled, setEnabled] = useState<Record<Service, boolean>>()
  const [service, select] = useState<Service>('stt')
  const [sample, choose] = useState<{ file: File; type: string }>()
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  const [preview, edit] = useState<string>()
  const { name, types } = services[service]
  const prefix = draft && !/\s$/.test(draft) ? draft + '\n' : draft
  const capacity = Math.max(0, 700 - prefix.length)
  const text = preview?.trim() ?? ''

  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    let active = true
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 5000)
    gateway('capabilities', controller.signal)
      .then(async (res) => res.ok && res.headers.get('Content-Type')?.includes('application/json')
        ? await res.json() : null)
      .then((data) => {
        if (!active) return
        setEnabled({ stt: data?.stt === true, ocr: data?.ocr === true })
        if (data?.stt !== true && data?.ocr === true) select('ocr')
      })
      .catch(() => { if (active) setEnabled({ stt: false, ocr: false }) })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      active = false
      panel.close()
      controller.abort()
      upload.current?.abort()
    }
  }, [])

  function finish(value?: string) {
    upload.current?.abort()
    dismissDialog(dialog.current, () => {
      dialog.current?.close()
      close(value)
    })
  }

  function pick(file?: File) {
    choose(undefined)
    warn('')
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase()
    const type = Object.entries(types).find(([key]) => key === ext)?.[1]
    if (!file.size || !type) return warn(messages[415])
    if (file.size >= 10_000_000) return warn(messages[413])
    choose({ file, type })
  }

  async function recognize() {
    if (!sample || upload.current || !enabled?.[service]) return
    const controller = new AbortController()
    upload.current = controller
    const timer = window.setTimeout(() => controller.abort(), 100_000)
    wait(true)
    warn('')
    try {
      const response = await gateway(service, controller.signal, {
        method: 'POST', headers: { 'Content-Type': sample.type }, body: sample.file,
      })
      if (!response.ok) return warn(messages[response.status] ?? 'Recognition is unavailable. Try again later.')
      const result = await response.json()
      if (typeof result?.text !== 'string' || !result.text.trim()) return warn(messages[422])
      edit(result.text)
      choose(undefined)
    } catch {
      warn(controller.signal.aborted ? messages[504] : 'Could not reach VNPT AI. Check the connection.')
    } finally {
      window.clearTimeout(timer)
      upload.current = null
      wait(false)
    }
  }

  return (
    <dialog className="vnpt-input" ref={dialog} aria-labelledby="vnpt-input-title"
      onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); finish() }}>
      <div className="row">
        <h2 id="vnpt-input-title"><img src="/vnpt-ai.svg" width="88" height="66" alt="VNPT AI" /></h2>
        <button type="button" className="icon" aria-label="Close VNPT AI" onClick={() => finish()}><X /></button>
      </div>
      <div className="vnpt-services">
        {(['stt', 'ocr'] as const).map((key) => {
          const { name, label, Icon } = services[key]
          return (
            <button key={key} type="button" disabled={!enabled?.[key] || pending}
              aria-pressed={enabled?.[key] === true && service === key}
              onClick={() => {
                if (key === service) return
                select(key)
                choose(undefined)
                edit(undefined)
                warn('')
              }}>
              <Icon />
              <strong>{name}</strong>
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      {!enabled || !enabled[service] ? (
        <p role="status">{enabled ? 'File recognition is off in this demo.' : 'Checking available services…'}</p>
      ) : preview !== undefined ? (
        <>
          <label>Review and edit the text
            <textarea rows={6} value={preview} onChange={(e) => edit(e.target.value)} />
          </label>
          <p role="status">{text.length > capacity
            ? `Shorten the text to ${capacity} characters to fit your draft.`
            : `${text.length} / ${capacity} characters. Review before adding to Query.`}</p>
          <button type="button" className="vnpt-confirm" disabled={!text || text.length > capacity}
            onClick={() => finish(prefix + text)}>
            Add to draft <ChevronRight />
          </button>
        </>
      ) : !capacity ? (
        <p role="status">Shorten your Query draft before adding more text.</p>
      ) : (
        <>
          <label>{Object.keys(types).join(', ').toUpperCase()} · under 10 MB
            <input key={service} type="file" aria-label={name + ' sample'}
              accept={Object.keys(types).map((ext) => '.' + ext).join(',')}
              disabled={pending} onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <p>Use synthetic samples only. Sending shares the file with VNPT {name} for recognition.</p>
          {error && <p role="alert">{error}</p>}
          <button type="button" className="vnpt-confirm" disabled={!sample || pending} onClick={recognize}>
            {pending ? 'Recognizing…' : 'Send to ' + name}
          </button>
        </>
      )}
      {!privateWorkspace && <a className="vnpt-meet" href="https://gomeet.vnpt.vn/" target="_blank" rel="noopener noreferrer">
        <Video />
        <span><strong>GoMeet</strong>Start or join a meeting in a new tab</span>
        <ExternalLink />
      </a>}
    </dialog>
  )
}
