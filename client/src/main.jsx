import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/lexend'
import './styles.css'
import { Store } from './store.jsx'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(<BrowserRouter><Store><App /></Store></BrowserRouter>)
