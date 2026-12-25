import './pip.css'

type Motion='idle'|'greeting'|'thinking'|'working'

export function Pip({motion}: {motion:Motion}){
  return <svg className="wk-pip" data-motion={motion} viewBox="0 0 128 128" aria-hidden="true">
    {motion==='greeting'&&<g className="pip-walk" opacity="0">
      <ellipse cx="55" cy="125" rx="40" ry="4" fill="currentColor" opacity=".14"/>
      <g className="pip-feet">
        <path fill="#132FAD" d="M32 98H49L48 117Q48 125 40 125H28C18 125 20 114 31 113Z"/>
        <path fill="#265BFF" d="M60 101H77L76 118Q76 126 68 126H55C45 126 47 115 59 114Z"/>
      </g>
    </g>}
    <g className="pip-body">
      <path fill="#96D8FF" d="M53 36C69 32 91 40 112 21Q121 14 120 29Q119 53 99 65L74 77Z"/>
      <path fill="#1638CC" d="M104 59C107 82 91 103 77 108C51 118 21 107 14 82Q22 44 64 41Z"/>
      <path fill="#265BFF" d="M7 75C7 46 27 26 55 26C76 25 86 43 115 32C122 29 126 33 121 42Q119 47 112 52C130 49 126 62 112 70Q103 75 92 77Q77 101 46 104C25 106 7 94 7 75Z"/>
      <g className="pip-wing">
        <path fill="#1638CC" d="M72 82C81 63 98 65 111 62Q123 59 120 72C118 84 105 92 89 92Q68 91 72 82Z"/>
        <path fill="#729AFF" d="M71 79Q78 67 103 65Q116 63 110 73Q103 83 84 85Q67 86 71 79Z"/>
      </g>
      <g className="pip-eyes" fill="white">
        <rect x="24" y="54" width="13" height="26" rx="6.5" transform="rotate(9 30 67)"/>
        <rect x="49" y="50" width="14" height="27" rx="7" transform="rotate(9 56 63)"/>
      </g>
      {motion==='greeting'&&<g className="pip-smile" fill="#FFABC2">
        <ellipse cx="21" cy="79" rx="7" ry="3.5"/>
        <ellipse cx="63" cy="74" rx="7" ry="3.5"/>
        <path d="M24 69Q31 55 37 67M49 65Q56 51 62 63" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round"/>
      </g>}
      {motion==='greeting'&&<g className="pip-lids" opacity="0" fill="#FFABC2">
        <ellipse cx="21" cy="80" rx="6" ry="3"/>
        <ellipse cx="63" cy="75" rx="6" ry="3"/>
        <path d="M23 67Q30 76 38 65M48 63Q55 72 63 61" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round"/>
      </g>}
    </g>
    {motion==='greeting'&&<g className="pip-zzz" opacity="0" fill="none" stroke="#5087FF" strokeWidth="4.5"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 41H25L15 51H25"/>
      <path d="M1 15H14L1 28H14"/>
      <path d="M20 -15H37L20 2H37"/>
    </g>}
    {motion==='greeting'&&<path className="pip-surprise" opacity="0" stroke="#FF9C29" strokeWidth="8"
      strokeLinecap="round" d="M0 25L-5 8M4 37v.1"/>}
    {motion==='greeting'&&<path className="pip-heart" fill="#FF507B"
      d="M16 28C13 25 1 18 1 10C1 1 11 -2 16 6C21 -2 31 1 31 10C31 18 19 25 16 28Z"/>}
  </svg>
}
