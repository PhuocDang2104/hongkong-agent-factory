import officeUrl from './AgentOffice.glb?url'

declare const __DISTRICT_URLS__: Record<string, string>

// Overlap the largest file with the Studio import. Leave connections free
// for the UI and workspace API, and match Three's anonymous CORS request.
export function preloadEnvironment() {
  if (typeof __DISTRICT_URLS__ === 'undefined') return
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'fetch'
  link.crossOrigin = 'anonymous'
  link.fetchPriority = 'low'
  link.href = __DISTRICT_URLS__['harbour.hdr']
  document.head.append(link)
}

// Start before importing Three. An error is consumed by the Agents floor only,
// even if the user switches to Archive while the rest of the scene loads.
export async function fetchAgentOffice(signal: AbortSignal): Promise<ArrayBuffer | Error> {
  try {
    const response = await fetch(officeUrl, { signal })
    if (!response.ok) throw Error('Office model HTTP ' + response.status)
    return await response.arrayBuffer()
  } catch (error) {
    return error instanceof Error ? error : Error('Could not fetch office model')
  }
}
