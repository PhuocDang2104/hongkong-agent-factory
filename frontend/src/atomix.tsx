import { createRoot } from 'react-dom/client'
import { privateWorkspace } from './features/studio/deployment'
import { signedIn } from './features/studio/DemoAccount'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'

const params = new URLSearchParams(location.search)
const root = document.getElementById('root')!
const login = location.pathname.replace(/\/$/, '') === '/login'
if (params.has('tool')) {
  void import('./features/studio/launch').then(({ launch }) => launch(params))
} else if (params.has('view')) {
  void import('./features/studio/Office').then(({ Office }) => createRoot(root).render(<Office />))
} else if (privateWorkspace) {
  void import('./features/studio/Landing').then(({ Landing }) =>
    createRoot(root).render(<Landing login={login} />))
} else {
  void import('../landing-kit/mount').then(({ mountLanding }) => mountLanding({ login, signedIn: signedIn() }))
}
