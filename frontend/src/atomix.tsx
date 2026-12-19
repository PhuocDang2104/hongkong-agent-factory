import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'

const params = new URLSearchParams(location.search)
const root = document.getElementById('root')!
if (params.has('tool')) {
  void import('./features/studio/launch').then(({ launch }) => launch(params))
} else if (params.has('view')) {
  void import('./features/studio/Office').then(({ Office }) => createRoot(root).render(<Office />))
} else {
  void import('./features/studio/Landing').then(({ Landing }) =>
    createRoot(root).render(<Landing login={location.pathname.replace(/\/$/, '') === '/login'} />))
}
