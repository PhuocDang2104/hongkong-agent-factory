import './pip.css'

type Motion='idle'|'thinking'|'working'

export function Pip({motion}: {motion:Motion}){
  return <svg className="wk-pip" data-motion={motion} viewBox="0 0 128 128" aria-hidden="true">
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
    </g>
  </svg>
}
