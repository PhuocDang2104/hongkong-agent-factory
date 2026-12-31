import { privateWorkspace } from './deployment'
// Only finalized turns cross into the workshop. No audio is retained by ATOMS.
type Input = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: (event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start(): void
  abort(): void
}
type Recognizer = new () => Input
const browser = window as Window & { SpeechRecognition?: Recognizer; webkitSpeechRecognition?: Recognizer }
const Mic = privateWorkspace ? undefined : browser.SpeechRecognition ?? browser.webkitSpeechRecognition
type Stop = () => void
export interface VoiceTransport {
  input: boolean
  output: boolean
  listen(language: string, interim: (value: string) => void, final: (value: string) => void, fail: (reason: string) => void): Stop
  speak(value: string, done: (error?: string) => void, language?: string): Stop
}

export const speech: VoiceTransport = {
  input: !!Mic && window.isSecureContext,
  output: !privateWorkspace && !!window.speechSynthesis && !!window.SpeechSynthesisUtterance,
  listen(language, interim, final, fail) {
    if (!Mic) throw Error('Speech recognition unavailable')
    const mic = new Mic()
    mic.lang = language
    mic.interimResults = true
    mic.continuous = false
    let open = true
    function stop() {
      if (!open) return
      open = false
      mic.abort()
    }
    mic.onresult = event => {
      if (!open) return
      const parts = Array.from(event.results)
      const text = parts.map(part => part[0].transcript).join(' ').trim()
      if (!text || !parts.every(part => part.isFinal)) return interim(text)
      stop()
      final(text)
    }
    mic.onerror = event => {
      if (!open) return
      open = false
      const errors: Record<string, string> = {
        'not-allowed': 'Microphone access is off. Allow it in your browser or type a message.',
        'service-not-allowed': 'Speech input is disabled by this browser. You can still type.',
        'no-speech': 'No speech detected. Start the microphone to try again.',
        'audio-capture': 'No microphone available. Check your input device or type below.',
        network: 'The speech service is unavailable. Try again or type below.',
      }
      fail(errors[event.error] ?? 'Voice input stopped. Try again or type a message.')
    }
    mic.onend = () => {
      if (open) { open = false; fail('Listening ended. Start the microphone to continue.') }
    }
    mic.start()
    return stop
  },
  speak(text, done, language = 'en-US') {
    if (privateWorkspace) throw Error('Browser voice services are disabled in private workspaces.')
    const output = new SpeechSynthesisUtterance(text)
    output.lang = language
    output.rate = 1.04
    let open = true
    const timeout = window.setTimeout(() => {
      stop()
      done('Voice playback timed out. The reply is shown below.')
    }, 48000)
    function stop() {
      if (!open) return
      open = false
      clearTimeout(timeout)
      speechSynthesis.cancel()
    }
    function end(error?: string) {
      if (!open) return
      clearTimeout(timeout)
      open = false
      done(error)
    }
    output.onend = () => end()
    output.onerror = () => end('Audio playback unavailable. The reply is shown below.')
    try { speechSynthesis.speak(output) }
    catch { end('Audio playback unavailable. The reply is shown below.') }
    return stop
  },
}
