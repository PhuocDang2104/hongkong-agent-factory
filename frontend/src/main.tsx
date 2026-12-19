import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'
import '@fontsource/noto-sans-tc/400.css'
import '@xyflow/react/dist/style.css'
import './app/style.css'
import App from './app/App'
createRoot(document.getElementById('root')!).render(<App />)
