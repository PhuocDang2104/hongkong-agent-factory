import { useId } from 'react'

// The vault sits in the graph even when the 3D office has released its WebGL context.
export function BankVault() {
  const id = useId()
  return <svg className="bank-vault" viewBox="0 0 160 160" aria-hidden="true">
    <defs>
      <linearGradient id={id+'-glass'}>
        <stop stopColor="#1c4ade"/>
        <stop offset=".24" stopColor="#297aff"/>
        <stop offset=".35" stopColor="#52b4ff"/>
        <stop offset=".65" stopColor="#2665ee"/>
        <stop offset="1" stopColor="#10399d"/>
      </linearGradient>
      <linearGradient id={id+'-lid'} x2=".7" y2="1">
        <stop stopColor="#fff"/>
        <stop offset="1" stopColor="#95ccff"/>
      </linearGradient>
      <linearGradient id={id+'-stone'}>
        <stop stopColor="#dceeff"/>
        <stop offset=".43" stopColor="#fff"/>
        <stop offset="1" stopColor="#94b9f8"/>
      </linearGradient>
    </defs>
    <ellipse cx="80" cy="130" rx="75" ry="24" fill="#1e52da" opacity=".13"/>
    {[125, 103, 81].map(y => <g key={y} transform={'translate(80 '+y+')'}>
      <path d="M-61 -17v17a61 19 0 0 0 122 0v-17Z" fill={'url(#'+id+'-glass)'}/>
      <ellipse cy="-17" rx="61" ry="19" fill={'url(#'+id+'-lid)'} stroke="#d4edff"/>
      <circle cx="41" cy="5" r="2" fill="#78fff4"/>
      <circle cx="49" cy="2" r="2" fill="#e5f5ff"/>
    </g>)}
    <path d="M34 65h93v5l-18 9H34Z" fill="#457aca"/>
    <path d="M34 65l17-8h76l-18 9H34Z" fill="white"/>
    <path d="M50 32h70v28l-13 6H42V38Z" fill="#1d52bc"/>
    {[42, 60, 78, 96].map(x => <g key={x} transform={'translate('+x+' 37)'}>
      <rect width="9" height="30" rx="2" fill={'url(#'+id+'-stone)'}/>
      <rect x="-2" y="25" width="13" height="4" rx="1" fill="#d5e7ff"/>
    </g>)}
    <path d="M34 36 73 11l16-6 39 24-16 7Z" fill="#90c5ff"/>
    <path d="M112 36l16-7v6l-16 7Z" fill="#437bdf"/>
    <path d="M34 36 73 11l39 25v6H34Z" fill={'url(#'+id+'-stone)'}/>
    <path d="M46 35 73 18l27 17Z" fill="#3066cc"/>
    <circle cx="73" cy="28" r="4" fill="#b7f8ff"/>
    <path d="M34 67h75v5H34Z" fill="white"/>
  </svg>
}
