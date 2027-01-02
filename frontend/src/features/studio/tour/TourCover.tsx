import { symbol } from '../Brand'

// Original, text-free illustration of the two surfaces in the tour.
// The mark is shared with the workspace. No remote media or splash animation.
export function TourCover() {
  return <div className="tour-cover" aria-hidden="true">
    <svg viewBox="0 0 540 232" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="tc-pane" x2=".26" y2="1">
          <stop stopColor="#fff"/><stop offset=".76" stopColor="#F8FAFF"/><stop offset="1" stopColor="#ECF2FF"/>
        </linearGradient>
        <linearGradient id="tc-mint" x2=".96" y2=".56">
          <stop stopColor="#37CD9B"/><stop offset="1" stopColor="#11996C"/>
        </linearGradient>
        <linearGradient id="tc-bubble" x2=".75" y2="1">
          <stop stopColor="#68B2FF"/><stop offset="1" stopColor="#3675FA"/>
        </linearGradient>
        <linearGradient id="tc-orbit" x2="1" y2=".1">
          <stop stopColor="white" stopOpacity="0"/><stop offset=".55" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity=".2"/>
        </linearGradient>
        <filter id="tc-shadow" x="-60%" y="-60%" width="220%" height="245%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#2b58ad" floodOpacity=".16"/>
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#2952b3" floodOpacity=".09"/>
        </filter>
        <clipPath id="tc-grid"><rect x="0" y="0" width="147" height="111" rx="16"/></clipPath>
      </defs>
      <path d="M-72 188C62 211 128 77 268 68C450 55 459 191 596 118" stroke="url(#tc-orbit)" strokeWidth="1.6" opacity=".72"/>
      <path d="M-22 114C30 40 125 10 267 97C382 168 457 199 568 129" stroke="url(#tc-orbit)" strokeWidth="1.2" opacity=".85"/>
      <g transform="translate(109 67) rotate(-11 72 54)" filter="url(#tc-shadow)">
        <rect y="3" width="147" height="111" rx="18" fill="#cbdafa"/>
        <rect width="147" height="111" rx="18" fill="url(#tc-pane)" stroke="white" strokeWidth="2"/>
        <circle cx="23" cy="25" r="10" fill="#bad4ff"/>
        <path d="M18 30a6 6 0 0 1 10 0M23 26a3 3 0 1 0 0-6a3 3 0 0 0 0 6" stroke="white" strokeWidth="1.9" strokeLinecap="round"/>
        <rect x="40" y="18" width="64" height="6" rx="3" fill="#a5b8dd"/>
        <rect x="40" y="28" width="40" height="4" rx="2" fill="#dae4f6"/>
        <path d="M27 44H89C105 44 105 67 89 67H26L15 71L17 61C12 54 17 44 27 44Z" fill="#e0e9fb"/>
        <path d="M29 55H80" stroke="#b6c8e7" strokeWidth="4.5" strokeLinecap="round"/>
        <path d="M68 75H120C127 75 133 81 131 90L134 101L123 97H68C52 97 52 75 68 75Z" fill="url(#tc-bubble)"/>
        {[73,84,95].map(x=><circle key={x} cx={x} cy="86" r="2.9" fill="white"/>)}
      </g>
      <g transform="translate(284 65) rotate(11 74 55)" filter="url(#tc-shadow)">
        <rect y="3" width="147" height="111" rx="16" fill="#c7d8ea"/>
        <g clipPath="url(#tc-grid)">
          <rect width="147" height="111" fill="url(#tc-pane)"/>
          <rect width="147" height="26" fill="url(#tc-mint)"/>
          {[14,23,32].map(x=><circle key={x} cx={x} cy="13" r="2.7" fill="white" opacity=".9"/>)}
          <path d="M0 47H147M0 68H147M0 89H147M30 26V111M84 26V111" stroke="#D3E6E5" strokeWidth="1.5"/>
          <path d="M41 37H66M41 57H73M41 78H64M41 99H68M97 37H128M97 78H121M97 99H124"
            stroke="#c4d4d9" strokeLinecap="round" strokeWidth="4.8"/>
          <path d="M84 47H147V68H84Z" fill="#CEF4E5" stroke="#19b47d" strokeWidth="2"/>
          <path d="M98 56L102 60L109 53" stroke="#11a376" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M117 57H134" stroke="#55ca9d" strokeWidth="4" strokeLinecap="round"/>
        </g>
        <rect width="147" height="111" rx="16" stroke="white" strokeWidth="2"/>
      </g>
      <path d="M270 25C271 36 274 39 284 40C274 42 271 44 270 55C268 44 266 42 256 40C266 39 268 36 270 25Z" fill="white"/>
      <path d="M93 66Q94 75 102 75Q94 76 93 84Q92 76 84 75Q92 74 93 66ZM452 134Q453 145 463 145Q453 146 452 156Q451 146 441 145Q451 145 452 134Z" fill="white" opacity=".9"/>
    </svg>
    <div className="tc-mark"><img src={symbol} alt=""/></div>
  </div>
}
