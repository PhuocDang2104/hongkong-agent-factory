import { studioOrigin, alternateOrigin, sheetOrigin } from './origins'

// Compiled separately for the isolated VPC and on-premises image. No runtime credentials.
export const privateWorkspace = import.meta.env.VITE_ATOMS_PRIVATE === 'true'
export const enterpriseEnabled = import.meta.env.VITE_ATOMS_UPGRADE === 'true'
const recorder = import.meta.env.VITE_ATOMS_RECORDER
const publicStudio = typeof location !== 'undefined' && !privateWorkspace && !enterpriseEnabled && recorder === 'public'
export const recorderWorkspaceEnabled = !privateWorkspace && !enterpriseEnabled && recorder === 'true'
export const recorderEnabled = recorderWorkspaceEnabled || (publicStudio && [
  studioOrigin,
  alternateOrigin,
].includes(location.origin))
export const paQueryEnabled = recorderEnabled
// Only the synthetic sheet is also public on the test origin.
export const sampleSheetEnabled = recorderEnabled || (publicStudio &&
  location.origin === sheetOrigin)
