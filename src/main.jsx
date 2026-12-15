import { createElement, StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const isLooksmaxxingRoute = window.location.pathname.replace(/\/+$/, '') === '/looksmaxxing'
if (isLooksmaxxingRoute) document.title = 'Aurea | Looksmaxxing'
const routeChunk = lazy(() =>
  isLooksmaxxingRoute
    ? import('./components/LooksmaxxingDemo.jsx')
    : import('./App.jsx')
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      {createElement(routeChunk)}
    </Suspense>
  </StrictMode>,
)
