import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { clerkKey, clerkRoutes } from './authRoutes'
import './index.css'

const currentPage = location.pathname.replace(/\/$/, '')
const Root = clerkKey && clerkRoutes.includes(currentPage)
  ? lazy(() => import('./components/ClerkAuth.jsx'))
  : lazy(() => import('./App.jsx'))

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={<main className="wrap workspace"><p role="status">Opening RealKYC…</p></main>}>
      <Root />
    </Suspense>
  </React.StrictMode>,
)
