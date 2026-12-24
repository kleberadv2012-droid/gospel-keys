import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initMidi } from './controller'

void initMidi()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.MODE === 'site' && 'serviceWorker' in navigator) {
  const link = document.createElement('link')
  link.rel = 'manifest'
  link.href = './manifest.webmanifest'
  document.head.append(link)
  void navigator.serviceWorker.register('./sw.js').catch(() => { /* só perde o modo sem internet */ })
}
