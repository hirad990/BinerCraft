import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import axios from 'axios'
import App from './App.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { CartProvider } from './context/CartContext.jsx'
import './styles/index.css'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `${window.location.origin}/bapi`
const normalizedBase = API_BASE_URL.replace(/\/$/, '')

function normalizeApiUrl(value) {
  if (!value) return value
  try {
    const url = new URL(value, window.location.origin)
    const apiPath = url.pathname === '/api' || url.pathname.startsWith('/api/')
    const legacyPath = ['/loloh', '/fozing'].some(prefix => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))
    if (apiPath && (url.origin === window.location.origin || url.origin === window.location.origin.replace('http:', 'https:'))) {
      return `${normalizedBase}${url.pathname}${url.search}${url.hash}`
    }
    if (legacyPath && url.origin === window.location.origin) {
      const suffix = url.pathname.replace(/^\/(?:loloh|fozing)(?=\/|$)/, '') || '/'
      return `${normalizedBase}${suffix}${url.search}${url.hash}`
    }
    if (url.origin === window.location.origin && (url.pathname === '/bapi' || url.pathname.startsWith('/bapi/'))) return url.toString()
  } catch { /* Leave non-URL values unchanged. */ }
  if (value === '/api' || value.startsWith('/api/')) return `${normalizedBase}${value}`
  return value
}

axios.defaults.baseURL = window.location.origin
axios.interceptors.request.use(config => {
  const normalized = normalizeApiUrl(config.url || '')
  if (normalized && normalized !== config.url) { config.baseURL = ''; config.url = normalized }
  const token = localStorage.getItem('token') || localStorage.getItem('binercraft_admin_token')
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

const nativeFetch = window.fetch.bind(window)
window.fetch = (input, init) => {
  if (typeof input === 'string') return nativeFetch(normalizeApiUrl(input), init)
  if (input instanceof Request) {
    const normalized = normalizeApiUrl(input.url)
    if (normalized !== input.url) return nativeFetch(new Request(normalized, input), init)
  }
  return nativeFetch(input, init)
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
