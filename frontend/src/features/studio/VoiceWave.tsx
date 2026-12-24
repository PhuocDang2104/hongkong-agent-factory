import { memo, useId } from 'react'

// Each ribbon fans out between two contours. Animate the three groups in CSS
// so editing the transcript never schedules an audio stream or a drawing loop.
function ribbon(offset: number, cycles: number, height: number) {
  return Array.from({ length: 13 }, (_, i) => {
    const depth = i / 12
    const phase = offset + depth * 1.65
    const points = Array.from({ length: 121 }, (_, j) => {
      const x = j / 120
      const envelope = Math.sin(Math.PI * x) ** 2
      const angle = Math.PI * 2 * (cycles * x + .042 * Math.sin(x * Math.PI * 4))
      const wave = Math.sin(angle + phase) + .22 * Math.sin(1.55 * angle - phase)
      return (x * 420).toFixed(1) + ',' + (82 + height * envelope * (1 - depth * .36) * wave).toFixed(1)
    })
    return <polyline key={i} points={points.join(' ')} strokeWidth={i === 0 ? 2.25 : 1.1}
      opacity={i === 0 ? .96 : .45 - .26 * depth} />
  })
}
const layers = [ribbon(1.1, 2.6, 49), ribbon(3.15, 2.25, 48), ribbon(-1.3, 2.45, 60)]

export const VoiceWave = memo(function VoiceWave() {
  const id = useId()
  return <svg className="voice-wave" viewBox="0 0 420 164" preserveAspectRatio="none" aria-hidden="true" fill="none" strokeLinejoin="round">
    <defs>
      <linearGradient id={id}>
        <stop stopColor="#04c8f7" stopOpacity="0" />
        <stop offset=".18" stopColor="#00b8f1" />
        <stop offset=".45" stopColor="#1677ff" />
        <stop offset=".62" stopColor="#3a50ff" />
        <stop offset=".83" stopColor="#8760ff" />
        <stop offset="1" stopColor="#847aff" stopOpacity="0" />
      </linearGradient>
    </defs>
    {layers.map((lines, i) => <g key={i} stroke={'url(#' + id + ')'}>{lines}</g>)}
  </svg>
})
