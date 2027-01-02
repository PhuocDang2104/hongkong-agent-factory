import { request } from './recorder/flow'
import {maskLocal} from './supplier/privacy'
import { VoiceLink } from './recorder/learn/voiceLink'
import { supportsDialogue } from './recorder/learn/liveAudio'
import type { VoiceTransport } from './speech'

export const qwenSpeech: VoiceTransport = {
  input: window.isSecureContext && supportsDialogue(),
  output: window.isSecureContext && typeof Audio === 'function',
  listen(language, _interim, final, fail) {
    let open = true
    function stop() {
      if (!open) return
      open = false
      link.close()
    }
    const link = new VoiceLink(event => {
      if (!open) return
      if (event.type === 'heard') {
        stop()
        if (event.text.trim()) final(event.text)
        else fail('No speech detected. Start the microphone to try again.')
      } else if (event.type === 'closed') {
        open = false
        fail('Voice input stopped. Try again or type a message.')
      }
    })
    void link.start(language.startsWith('vi') ? 'vi' : 'en', 'tab', undefined, 'query')
    return stop
  },
  speak(text, done, language = 'en-US') {
    const controller = new AbortController()
    const audio = new Audio()
    let url = ''
    const stop = () => {
      controller.abort()
      window.clearTimeout(timeout)
      audio.pause()
      if (url) URL.revokeObjectURL(url)
    }
    const finish = (error?: string) => {
      if (controller.signal.aborted) return
      stop()
      done(error)
    }
    const timeout = window.setTimeout(() => finish('Voice playback timed out. The reply is shown below.'), 96000)
    audio.onended = () => finish()
    audio.onerror = () => finish('Audio unavailable. You can read the response here.')
    const body = { consent: true, text: maskLocal(text).slice(0, 750), locale: language.startsWith('vi') ? 'vi' : 'en' }
    void request<{ audio: string }>('learn/speak', body, controller.signal).then(async data => {
      if (controller.signal.aborted) return
      const bytes = Uint8Array.from(atob(data.audio), c => c.charCodeAt(0))
      url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
      audio.src = url
      await audio.play()
    }).catch(() => finish('Audio unavailable. You can read the response here.'))
    return stop
  },
}
