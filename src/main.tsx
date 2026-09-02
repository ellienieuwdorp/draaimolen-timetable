import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { UPDATED_KEY } from './store'
import './styles.css'

// autoUpdate reloads the page once the new worker takes over; the flag survives the reload so App can show the toast.
if ('serviceWorker' in navigator) {
  let hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) sessionStorage.setItem(UPDATED_KEY, '1')
    hadController = true
  })
  registerSW({ immediate: true })
}

render(<App />, document.getElementById('app')!)
