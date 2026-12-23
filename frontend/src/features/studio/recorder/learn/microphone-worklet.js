// Static same-origin worklet. Its output is silent, so the mic never plays through the speakers.
class VoiceCapture extends globalThis.AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0]
    if (channel?.length) {
      const block = new Int16Array(channel.length)
      for (let i = 0; i < block.length; i++) {
        block[i] = Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767)
      }
      this.port.postMessage(block.buffer, [block.buffer])
    }
    return true
  }
}

globalThis.registerProcessor('atoms-microphone', VoiceCapture)
