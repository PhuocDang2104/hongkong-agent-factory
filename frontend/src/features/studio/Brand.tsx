import './brand.css'
import vnpt from './vnpt.svg'

export const symbol = vnpt + '#symbol'
export const product = 'VNPT Agent Factory'
export const eventName = 'VNPT AI Hackathon 2026'

export function Wordmark() {
  return (
    <>
      <img width="34" height="45" alt="VNPT" src={vnpt} />
      <span className="wordmark">Agent Factory</span>
    </>
  )
}
