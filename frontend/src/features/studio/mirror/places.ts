import type { Suggestion } from './analysis'
import { ask, type Place, type Report } from './bridge'

// Page titles come from other sites. Accept a web link and one short line of text, nothing else.
function shown({ link, name }: Place) {
  if (typeof link !== 'string' || link.length > 500 || !/^https?:\/\/[^\s"<>]+$/.test(link)) return ''
  const label = typeof name === 'string' ? name.replace(/[\p{C}\s“”"]+/gu, ' ').trim().slice(0, 120) : ''
  return (label && `“${label}”, `) + link
}

// Fills the source and destination lines with the links and file names Mirror kept on this device.
// The extension is asked only when the person wants the prompt, and the result waits in the editable box until they send it.
export async function withPlaces(item: Suggestion, report: Report) {
  const ref = item.evidence.find(key => key.startsWith('P'))
  const steps = ref && report.patterns[Number(ref.slice(1)) - 1]?.steps
  if (!steps || !item.open || !report.started) return item.prompt
  const places = (await ask('places', { steps, started: report.started }))?.places
  let prompt = item.prompt
  for (const end of ['source', 'target'] as const) {
    const line = item.open[end], list = places?.[end]
    const found = Array.isArray(list) ? list.slice(0, 3).map(shown).filter(Boolean) : []
    // The line ends with a request to ask. Everything before its last colon names the place.
    if (line && found.length) prompt = prompt.replace(line, () => line.slice(0, line.lastIndexOf(':') + 2) + found.join('; '))
  }
  return prompt
}
