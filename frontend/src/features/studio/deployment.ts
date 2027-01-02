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
// Opt-in, loopback-only UX review. Do not enable the hosted recorder or a private workspace.
export const guidePreview = import.meta.env.DEV && import.meta.env.MODE === 'standalone' &&
  import.meta.env.VITE_GUIDE_PREVIEW === 'true' && !privateWorkspace && !enterpriseEnabled &&
  typeof location !== 'undefined' && ['127.0.0.1', 'localhost'].includes(location.hostname)
export const paQueryEnabled = recorderEnabled || guidePreview
// Public Studio gets the walkthrough, never the preview's mock routes or recorder.
export const hostedTour = publicStudio && recorderEnabled
export const productTourEnabled = hostedTour || guidePreview
// Only the synthetic sheet is also public on the test origin.
export const sampleSheetEnabled = recorderEnabled || (publicStudio &&
  location.origin === sheetOrigin)
