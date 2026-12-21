import './brand.css'
import mark from '../../../landing-kit/landing/assets/mark.svg'

export const symbol = mark
export const product = 'ATOMS'
export const fullName = 'Agentic Tool Operations & Manufacturing for Sovereignty'
export const tagline = 'A Sovereign AI Agents Software Factory for Banking'
export const eventName = 'VNPT AI Hackathon 2026'

export function Wordmark() {
  return (
    <>
      <img className="atoms-mark" width="36" height="36" alt="" src={symbol} />
      <span className="wordmark" title={fullName}>{product}</span>
    </>
  )
}
