import './brand.css'
import vnpt from './vnpt.svg'

export const symbol = vnpt + '#symbol'
export const product = 'ATOMS'
export const fullName = 'Agentic Tool Operations & Manufacturing for Sovereignty'
export const tagline = 'A Sovereign AI Agents Software Factory for Banking'
export const eventName = 'VNPT AI Hackathon 2026'

export function Wordmark() {
  return (
    <>
      <img width="34" height="45" alt="VNPT" src={vnpt} />
      <span className="wordmark" title={fullName}>{product}</span>
    </>
  )
}
