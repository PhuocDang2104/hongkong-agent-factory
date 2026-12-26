import { createRoot } from 'react-dom/client'
import { privateWorkspace, recorderEnabled, recorderWorkspaceEnabled, sampleSheetEnabled } from './features/studio/deployment'
import { dismissFactoryLoader, showFactoryLoader } from './features/studio/factoryLoader'
import { initialLanguage } from './features/studio/language'
import { restoreSession } from './features/studio/employee'
import { preloadEnvironment } from './plugins/office3d/atomix/AgentSource'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'
import './features/studio/workspace-theme.css'

restoreSession()
const params = new URLSearchParams(location.search)
// Explicit sample links still go straight to suggestions.
if (recorderEnabled && !recorderWorkspaceEnabled && params.get('view') === 'mirror' && params.get('sample') === '1') {
  params.set('view', 'pa')
  params.set('mode', 'suggestions')
  params.delete('sample')
  history.replaceState(history.state, '', '?' + params)
}
const root = document.getElementById('root')!
// Public sites allow the walkthrough and its scratch tabs, without the saved-agent or teaching routes.
const demo = recorderEnabled && !params.has('agent') &&
  (!params.has('mode') || (params.get('mode') === 'free' && params.has('scratch')))
const login = location.pathname.replace(/\/$/, '') === '/login'
if (sampleSheetEnabled && location.pathname === '/supplier-status-test') {
  void import('./features/studio/supplier/SampleSheet').then(
    ({ SampleSheet }) => createRoot(root).render(<SampleSheet />))
} else if (recorderWorkspaceEnabled && ['pa', 'assistant'].includes(params.get('view') ?? '')) {
  void import('./features/studio/assistant/Assistant').then(
    ({ Assistant }) => createRoot(root).render(<Assistant />))
} else if ((recorderWorkspaceEnabled || demo) && params.get('view') === 'workspace') {
  if (params.get('demo') === 'supplier' && !params.has('mode') && !params.has('agent')) {
    void import('./features/studio/recorder/supplier/SupplierWorkspace').then(
      ({ SupplierWorkspace }) => createRoot(root).render(<SupplierWorkspace />))
  } else void import('./features/studio/recorder/workspace/Workspace').then(
    ({ Workspace }) => createRoot(root).render(<Workspace />))
} else if (recorderWorkspaceEnabled && params.get('view') === 'recorder') {
  if (params.get('recipe') === 'invoice') {
    void import('./features/studio/recorder/Recorder').then(
      ({ Recorder }) => createRoot(root).render(<Recorder />))
  } else {
    void import('./features/studio/recorder/learn/LearningStudio').then(
      ({ LearningStudio }) => createRoot(root).render(<LearningStudio />))
  }
} else if (params.has('tool') && !(recorderEnabled && params.get('view') === 'recorder')) {
  void import('./features/studio/launch').then(({ launch }) => launch(params))
} else if (params.get('view') === 'mirror-setup' && !privateWorkspace) {
  void import('./features/studio/mirror/Setup').then(
    ({ Setup }) => createRoot(root).render(<Setup />))
} else if (params.has('view')) {
  // Navigation time already includes the wait on the login page.
  const agents3d = params.get('view') === 'agents' && params.get('mode') !== '2d'
  const arrival = agents3d && params.get('intro') === '1'
  if (params.get('view') === 'building' || arrival)
    showFactoryLoader(initialLanguage(), 0)
  void import('./features/studio/Office').then(
    ({ Office }) => createRoot(root).render(<Office />),
    () => {
      dismissFactoryLoader()
      const vi = initialLanguage() === 'vi'
      createRoot(root).render(<main>
        <p>{vi ? 'Không tải được Factory.' : 'Could not load Factory.'}</p>
        <button onClick={() => location.reload()}>{vi ? 'Thử lại' : 'Retry'}</button>
      </main>)
    },
  )
  if (agents3d && !document.hidden) {
    preloadEnvironment()
    // Office still owns mounting, retries and the 2D fallback.
    void import('./plugins/office3d/atomix/Studio').catch(() => {})
  }
} else if (privateWorkspace) {
  void import('./features/studio/Landing').then(({ Landing }) =>
    createRoot(root).render(<Landing login={login} />))
} else {
  void import('../landing-kit/mount').then(({ mountLanding }) => mountLanding(login))
}
