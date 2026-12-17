import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Root } from '../../ui/Root'
import '../../ui/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')
const windowApi = window.gameWindow
const contentApi = window.gameContent
const savesApi = window.gameSaves
if (!windowApi || !contentApi || !savesApi)
  throw new Error(
    'Missing window.gameWindow, window.gameContent or window.gameSaves: the preload did not run',
  )

createRoot(root).render(
  <StrictMode>
    <Root windowApi={windowApi} contentApi={contentApi} savesApi={savesApi} />
  </StrictMode>,
)
