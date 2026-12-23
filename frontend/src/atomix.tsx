import { createRoot } from 'react-dom/client'
import { privateWorkspace } from './features/studio/deployment'
import { dismissFactoryLoader, showFactoryLoader } from './features/studio/factoryLoader'
import { initialLanguage } from './features/studio/language'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'

const params = new URLSearchParams(location.search)
const root = document.getElementById('root')!
const login = location.pathname.replace(/\/$/, '') === '/login'
if (params.has('tool')) {
  void import('./features/studio/launch').then(({ launch }) => launch(params))
} else if (!privateWorkspace && params.get('view') === 'mirror-setup') {
  void import('./features/studio/mirror/Setup').then(({ Setup }) => createRoot(root).render(<Setup />))
} else if (!privateWorkspace && params.get('view') === 'mirror') {
  const app = createRoot(root)
  void import('./features/studio/mirror/Mirror').then(
    ({ Mirror }) => app.render(<Mirror onReview={async (reviewDraft, language) => {
      const { Office } = await import('./features/studio/Office')
      history.replaceState(null, '', '/?view=canvas&lang=' + language)
      document.title = 'ATOMS | Factory'
      app.render(<Office reviewDraft={reviewDraft} />)
    }} />),
    () => app.render(<main>
      <p>{initialLanguage() === 'vi' ? 'Không tải được Mirror.' : 'Could not load Mirror.'}</p>
      <a href={'/?view=canvas&lang=' + initialLanguage()}>Factory</a>
    </main>),
  )
} else if (params.has('view')) {
  // Navigation time already includes the wait on the login page.
  if (params.get('view') === 'building') showFactoryLoader(initialLanguage(), 0)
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
} else if (privateWorkspace) {
  void import('./features/studio/Landing').then(({ Landing }) =>
    createRoot(root).render(<Landing login={login} />))
} else {
  void import('../landing-kit/mount').then(({ mountLanding }) => mountLanding(login))
}
