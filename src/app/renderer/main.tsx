import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Root } from '../../ui/Root'
import '../../ui/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')
const windowApi = window.gameWindow
const contentApi = window.gameContent
if (!windowApi || !contentApi)
  throw new Error('Missing window.gameWindow or window.gameContent: the preload did not run')

createRoot(root).render(
  <StrictMode>
    <Root windowApi={windowApi} contentApi={contentApi} />
  </StrictMode>,
)
