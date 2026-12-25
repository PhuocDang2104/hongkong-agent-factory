import officeUrl from './AgentOffice.glb?url'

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
