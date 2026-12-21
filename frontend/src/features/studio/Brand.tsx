import './brand.css'
import atoms from '../../../landing-kit/landing/assets/atoms.svg'
import vnpt from './vnpt.svg'

export { atoms }
export const symbol = vnpt + '#symbol'
export const product = 'ATOMS'
export const fullName = 'Agentic Tool Operations & Manufacturing for Sovereignty'
export const tagline = 'A Sovereign AI Agents Software Factory for Banking'
export const eventName = 'VNPT AI Hackathon 2026'

export function Wordmark() {
  return (
    <>
      <img className="atoms-mark" width="35" height="35" alt="" src={atoms} />
      <span className="wordmark" title={fullName}>{product}</span>
      <img className="group-mark" width="33" height="44" alt="VNPT Group" src={vnpt} />
    </>
  )
}
