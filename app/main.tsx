import { createRoot } from 'react-dom/client'
import { loadLocalLibrary } from './platform/localLibrary'
import '@fontsource-variable/dm-sans/index.css'
import './styles/base.css'
import './styles/controls.css'
import './styles/library.css'
import './styles/cases.css'
import './styles/responsive.css'
import './styles/retrieval.css'
import './styles/calculator.css'
import './styles/study.css'
import './styles/topics.css'
import './styles/reading.css'

async function mount() {
  await loadLocalLibrary()
  const { App } = await import('./shell/App')
  createRoot(document.getElementById('root')!).render(<App />)
}
void mount()
