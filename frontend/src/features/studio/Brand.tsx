import './brand.css'
import mark from '../../../landing-kit/landing/assets/mark.svg'

export const symbol = mark
export const product = 'ATOMS'
export const fullName = 'Agentic Tool Operations & Manufacturing for Sovereignty'
export const tagline = 'Build AI agents with drag-and-drop skills'
export const eventName = 'Hong Kong · No-Code Agent Studio'

export function Wordmark() {
  return (
    <>
      <img className="atoms-mark" width="36" height="36" alt="" src={symbol} />
      <span className="wordmark" title={fullName}>{product}</span>
    </>
  )
}
