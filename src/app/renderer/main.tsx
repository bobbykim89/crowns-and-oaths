import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '../../ui/App'
import '../../ui/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')
const windowApi = window.gameWindow
if (!windowApi) throw new Error('Missing window.gameWindow: the preload did not run')

createRoot(root).render(
  <StrictMode>
    <App windowApi={windowApi} />
  </StrictMode>,
)
