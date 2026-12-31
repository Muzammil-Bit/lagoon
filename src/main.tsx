import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@xyflow/react/style.css'
import '@fontsource-variable/inter'
import '@fontsource-variable/gabarito'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startLibrary } from './model/library'
import { useLagoon } from './model/store'
import { fontsReady, hidePreloader } from './preloader'

async function start() {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const follow = () => useLagoon.getState().setScheme(dark.matches ? 'dark' : 'light')
  follow()
  dark.addEventListener('change', follow)

  await fontsReady()
  await startLibrary()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await hidePreloader()
}
// In a function, because Mermaid's language support can't load while this file is still waiting.
void start()
