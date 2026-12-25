import './nep.css'

// Nếp executes the recorded workflow. Pip remains the assistant on Canvas.
export function Nep({motion}:{motion:'idle'|'thinking'|'working'}){
  return <svg className="wk-nep" data-motion={motion} viewBox="0 0 128 128" aria-hidden="true">
    <g className="nep-body">
      <path fill="#153A38" d="M4 50L29 32L38 54Z"/>
      <path fill="#0B6256" d="M35 73L78 66L66 114Z"/>
      <path fill="#084C48" d="M72 85L124 63L101 94Z"/>
      <path fill="#15B690" d="M17 52L29 29L55 22L79 46L97 85L65 103L26 81Z"/>
      <path fill="#ABF6CF" d="M17 52L61 63L65 103L26 81Z"/>
      <path fill="#084C48" d="M65 103L52 60L101 85Z"/>
      <g className="nep-wing">
        <path fill="#008979" d="M49 60L114 9L108 57L90 84Z"/>
        <path fill="#54DBAB" d="M49 60L114 9L75 66Z"/>
        <path fill="#008471" d="M88 84L114 9L108 57Z"/>
        <path fill="#0AB796" d="M49 60L75 66L90 84Z"/>
      </g>
      <circle className="nep-eyes" cx="37" cy="42" r="7" fill="#0B2928"/>
    </g>
  </svg>
}
