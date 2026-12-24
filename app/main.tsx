import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { Brand } from './components/Common'
import { Busy } from './components/Status'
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
import './styles/status.css'

function Startup({ stage, failed = false }: { stage: string; failed?: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 12000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <main className="startup">
      <Brand />
      {failed ? (
        <p role="alert">Fieldbook couldn’t open the study screen. Reopen the app to try again.</p>
      ) : (
        <Busy>{stage}</Busy>
      )}
      {!failed && slow && (
        <p>Large libraries can take a moment. Check for a permission window behind Fieldbook.</p>
      )}
      {(failed || slow) && (
        <button className="secondary" onClick={() => window.location.reload()}>
          Try again
        </button>
      )}
    </main>
  )
}

const root = createRoot(document.getElementById('root')!)
async function mount() {
  root.render(<Startup stage="Opening your study library…" />)
  await loadLocalLibrary(() => root.render(<Startup stage="Checking questions and figures…" />))
  const { App } = await import('./shell/App')
  root.render(<App />)
}
void mount().catch(() => root.render(<Startup stage="" failed />))
