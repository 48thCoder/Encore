import { createRoot } from 'react-dom/client'
// @ts-expect-error Fontsource stylesheet import has no TypeScript declaration.
import '@fontsource-variable/dm-sans'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App/>)
