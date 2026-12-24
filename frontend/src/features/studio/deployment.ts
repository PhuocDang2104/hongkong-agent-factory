// Compiled separately for the isolated VPC and on-premises image. No runtime credentials.
export const privateWorkspace = import.meta.env.VITE_ATOMS_PRIVATE === 'true'
export const enterpriseEnabled = import.meta.env.VITE_ATOMS_UPGRADE === 'true'
const recorder = import.meta.env.VITE_ATOMS_RECORDER
const publicStudio = !privateWorkspace && !enterpriseEnabled && recorder === 'public'
export const recorderEnabled = (!privateWorkspace && !enterpriseEnabled && recorder === 'true') ||
  (publicStudio && location.origin === 'https://atoms-vnpt.duckdns.org')
// Production Studio has Pip and Query, without the separate Skill Recorder surface.
export const paQueryEnabled = recorderEnabled || (publicStudio &&
  location.origin === 'https://vnpt-agent-factory.34-87-189-25.sslip.io')
export const recorderWorkspaceEnabled = recorderEnabled && recorder === 'true'
// Only the synthetic sheet is also public on the test origin.
export const sampleSheetEnabled = recorderEnabled || (publicStudio &&
  location.origin === 'https://studio-test.atoms-vnpt.duckdns.org')
