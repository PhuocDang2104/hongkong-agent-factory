// Compiled separately for the isolated VPC and on-premises image. No runtime credentials.
export const privateWorkspace = import.meta.env.VITE_ATOMS_PRIVATE === 'true'
export const enterpriseEnabled = import.meta.env.VITE_ATOMS_UPGRADE === 'true'
const recorder = import.meta.env.VITE_ATOMS_RECORDER
const publicStudio = !privateWorkspace && !enterpriseEnabled && recorder === 'public'
export const recorderWorkspaceEnabled = !privateWorkspace && !enterpriseEnabled && recorder === 'true'
export const recorderEnabled = recorderWorkspaceEnabled || (publicStudio && [
  'https://atoms-vnpt.duckdns.org',
  'https://vnpt-agent-factory.34-87-189-25.sslip.io',
].includes(location.origin))
export const paQueryEnabled = recorderEnabled
// Only the synthetic sheet is also public on the test origin.
export const sampleSheetEnabled = recorderEnabled || (publicStudio &&
  location.origin === 'https://studio-test.atoms-vnpt.duckdns.org')
