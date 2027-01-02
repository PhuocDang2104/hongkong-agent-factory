import { useLanguage } from './language'
import { useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronRight, ScanText, X } from 'lucide-react'
import './ai-input.css'
import { dismissDialog } from './factoryMotion'
import {maskLocal} from './supplier/privacy'

const services = {
  stt: {
    name: 'Qwen ASR',
    label: 'Audio to text · STT / ASR',
    types: { wav: 'audio/wav', mp3: 'audio/mpeg' },
    Icon: AudioLines,
  },
  ocr: {
    name: 'Qwen OCR',
    label: 'Document to text · OCR',
    types: { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' },
    Icon: ScanText,
  },
}
type Service = keyof typeof services
type InputProps = { draft: string; close: (value?: string) => void }
const errorsVi: Record<number, string> = {
  413: 'Chọn tệp nhỏ hơn 10 MB.',
  415: 'Định dạng tệp chưa được hỗ trợ.',
  422: 'Không tìm thấy văn bản. Hãy thử một mẫu rõ hơn.',
  429: 'Đã đạt giới hạn nhận dạng của bản demo.',
  504: 'Quá thời gian nhận dạng. Hãy thử một mẫu ngắn hơn.',
}
const errorsEn: Record<number, string> = {
  413: 'Choose a smaller file under 10 MB.',
  415: 'The file format is not supported.',
  422: 'No text found. Try a clearer sample.',
  429: 'The demo has reached its recognition limit.',
  504: 'Recognition timed out. Try a shorter sample.',
}

function gateway(path: string, signal: AbortSignal, init?: RequestInit) {
  return fetch('/api/ai/' + path, {
    mode: 'same-origin', redirect: 'error', cache: 'no-store', signal, ...init,
  })
}

export function AiInput({ draft, close }: InputProps) {
  const { vi, t } = useLanguage()
  const messages = vi ? errorsVi : errorsEn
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
  const capacity = Math.max(0, 16_000 - prefix.length)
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
      let source:Blob=sample.file
      if(service==='ocr'&&sample.type.startsWith('image/')){
        const {privateImage}=await import('./privateMedia')
        try{
          source=await privateImage(sample.file,controller.signal,sample.type==='image/png'?'.png':'.jpg',9_999_999)
        }catch{
          return warn(t('Đã dừng gửi ảnh. Chọn ảnh rõ chữ và chỉ dùng dữ liệu giả lập.',
            'Image withheld. Choose a clear image with synthetic data.'))
        }
      }
      const response = await gateway(service, controller.signal, {
        method: 'POST', headers: { 'Content-Type': sample.type }, body: source,
      })
      if (!response.ok) return warn(messages[response.status] ?? t('Tạm thời không thể nhận dạng. Vui lòng thử lại sau.', 'Recognition is unavailable. Try again later.'))
      const result = await response.json()
      if (typeof result?.text !== 'string' || !result.text.trim()) return warn(messages[422])
      edit(maskLocal(result.text))
      choose(undefined)
    } catch {
      warn(controller.signal.aborted ? messages[504] : t('Không thể kết nối với AI tools. Hãy kiểm tra kết nối mạng.', 'Could not reach AI tools. Check the connection.'))
    } finally {
      window.clearTimeout(timer)
      upload.current = null
      wait(false)
    }
  }

  return (
    <dialog className="ai-input" ref={dialog} aria-labelledby="ai-input-title"
      onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); finish() }}>
      <div className="row">
        <h2 id="ai-input-title"><img src="/ai-tools.svg" width="88" height="66" alt="AI tools" /></h2>
        <button type="button" className="icon" aria-label={t('Đóng AI tools', 'Close AI tools')} onClick={() => finish()}><X /></button>
      </div>
      <div className="ai-services">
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
              <span>{t(key === 'stt' ? 'Chuyển giọng nói thành văn bản · STT / ASR' : 'Trích xuất văn bản · OCR', label)}</span>
            </button>
          )
        })}
      </div>
      {!enabled || !enabled[service] ? (
        <p role="status">{enabled ? t('Bản demo này chưa hỗ trợ nhận dạng tệp.', 'File recognition is off in this demo.') : t('Đang kiểm tra dịch vụ…', 'Checking available services…')}</p>
      ) : preview !== undefined ? (
        <>
          <label>{t('Xem và chỉnh sửa văn bản', 'Review and edit the text')}
            <textarea rows={6} value={preview} onChange={(e) => edit(e.target.value)} />
          </label>
          <p role="status">{text.length > capacity
            ? t(`Rút gọn văn bản còn ${capacity} ký tự để vừa với bản nháp.`, `Shorten the text to ${capacity} characters to fit your draft.`)
            : t(`${text.length} / ${capacity} ký tự. Kiểm tra trước khi thêm vào Query.`, `${text.length} / ${capacity} characters. Review before adding to Query.`)}</p>
          <button type="button" className="ai-confirm" disabled={!text || text.length > capacity}
            onClick={() => finish(prefix + maskLocal(text))}>
            {t('Thêm vào bản nháp', 'Add to draft')} <ChevronRight />
          </button>
        </>
      ) : !capacity ? (
        <p role="status">{t('Rút gọn bản nháp trong Query trước khi thêm nội dung.', 'Shorten your Query draft before adding more text.')}</p>
      ) : (
        <>
          <label>{Object.keys(types).join(', ').toUpperCase()} {t('· dưới 10 MB', '· under 10 MB')}
            <input key={service} type="file" aria-label={name + t(' mẫu', ' sample')}
              accept={Object.keys(types).map((ext) => '.' + ext).join(',')}
              disabled={pending} onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <p>{t('Chỉ dùng dữ liệu mô phỏng. Tệp sẽ được gửi đến', 'Use synthetic samples only. Sending shares the file with')} {name} {t('để nhận dạng.', 'for recognition.')}</p>
          {service==='ocr'&&<p>{t('Ảnh được che tự động trên máy, có thể bỏ sót. PDF sẽ được gửi nguyên tệp đến ATOMS để kiểm tra.',
            'Images are masked on device. OCR can miss details. ATOMS receives the entire PDF for review.')}</p>}
          {error && <p role="alert">{error}</p>}
          <button type="button" className="ai-confirm" disabled={!sample || pending} onClick={recognize}>
            {pending ? t('Đang nhận dạng…', 'Recognizing…') : t('Gửi đến ', 'Send to ') + name}
          </button>
        </>
      )}
    </dialog>
  )
}
