import { memo } from 'react'
import { face, mascots, pupil, type Mascot, type Voxel } from '@/plugins/office3d/atomix/Mascots'
import { seats } from '@/plugins/office3d/atomix/Seating'

function hex(value: number) {
  return '#' + value.toString(16).padStart(6, '0')
}
const AnimalPortrait = memo(function AnimalPortrait({ mascot }: { mascot: Mascot }) {
  const accent = hex(mascot.jacket)
  const blocks: Voxel[] = [
    ...face(mascot),
    ...[-1, 1].flatMap(s => pupil.map(([x, y, z, w, h, d, color]): Voxel =>
      [x + 3.45 * s, y + 0.78, z + 6.4, w, h, d, color])),
  ]
  return (
    <svg className="portrait" data-animal={mascot.animal} aria-hidden="true" viewBox="0 0 24 24"
      style={{ background: accent + '1d' }} shapeRendering="crispEdges">
      <title>{mascot.animal}</title>
      <g stroke="none">
        <path fill={accent} d="M4 24v-3h2v-2h2v-2h8v2h2v2h2v3Z" />
        <path fill="#fffcf5" d="M9 18h6v2h-1v2h-1v2h-2v-2h-1v-2H9Z" />
        <path fill="#13203b" d="M11 20h2v4h-2Z" />
        {blocks.sort((a, b) => (a[2] + a[5] / 2) - (b[2] + b[5] / 2))
          .map(([x, y, , w, h, , color], i) => (
            <rect key={i} x={12 + x - w / 2} y={12.5 - y - h / 2} width={w} height={h} fill={hex(color)} />
          ))}
      </g>
    </svg>
  )
})
export function Portrait({ id, robot }: { id: string; robot?: { shirt: number; style: number } }) {
  const s = robot ?? seats.find((s) => s.id === id)!
  const accent = hex(s.shirt)
  if (!robot && mascots[id]) return <AnimalPortrait mascot={mascots[id]} />
  const antenna = 24 + (s.style - 1) * 7
  return (
    <svg className="portrait" aria-hidden="true" viewBox="0 0 48 48" style={{ background: accent + '29' }}>
      <g stroke="none" fill={accent}>
        <rect x="10" y="37" width="28" height="23" rx="11" />
        <rect x="17" y="40" width="14" height="9" rx="4" fill="#f6fbff" />
        <circle cx="24" cy="44" r="2.6" fill={accent} />
        <path d={`M24 12 L${antenna} 5`} stroke={accent} strokeWidth="2.5" />
        <circle cx={antenna} cy="5" r="3.4" />
        <circle cx={antenna - 1} cy="4" r="1" fill="white" />
        <rect x="2" y="18" width="44" height="14" rx="5" />
        <rect x="6" y="10" width="36" height="29" rx="12" fill="#bdcfe1" />
        <rect x="6" y="9" width="36" height="28" rx="12" fill="#f9fcff" />
        <rect x="9" y="14" width="30" height="20" rx="9" fill="#11243d" />
        <path d="M13 20 Q14 17 19 17" fill="none" stroke="#456584" strokeWidth="2" strokeLinecap="round" />
        {[17, 31].map((x) => (
          <g key={x}>
            <rect x={x - 2} y="20" width="4" height="7" rx="2" fill="#70efff" />
            <ellipse cx={x < 24 ? 15 : 33} cy="28" rx="2" ry="1" fill="#ff9fa9" />
          </g>
        ))}
        <path d="M21 27 Q24 31 27 27" stroke="#91f7ff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  )
}
