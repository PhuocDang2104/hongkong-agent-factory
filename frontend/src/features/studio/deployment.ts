// Compiled separately for the isolated VPC and on-premises image. No runtime credentials.
export const privateWorkspace = import.meta.env.VITE_ATOMS_PRIVATE === 'true'
export const enterpriseEnabled = import.meta.env.VITE_ATOMS_UPGRADE === 'true'
const recorder = import.meta.env.VITE_ATOMS_RECORDER
export const recorderEnabled = !privateWorkspace && !enterpriseEnabled && (recorder === 'true' ||
  (recorder === 'public' && location.origin === 'https://atoms-vnpt.duckdns.org'))
export const recorderWorkspaceEnabled = recorderEnabled && recorder === 'true'
// Only the synthetic sheet is also public on the test origin.
export const sampleSheetEnabled = recorderEnabled || (!privateWorkspace && !enterpriseEnabled &&
  recorder === 'public' && location.origin === 'https://studio-test.atoms-vnpt.duckdns.org')
