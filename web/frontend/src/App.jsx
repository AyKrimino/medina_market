import { useState } from 'react'
import Catalogue from './components/Catalogue.jsx'
import Client from './components/Client.jsx'
import Admin from './components/Admin.jsx'
import './App.css'

const ONGLETS = ['Catalogue', 'Client', 'Admin']

// Composants rendus par onglet (pas de router, juste du state)
const VUES = { Catalogue, Client, Admin }

function App() {
  const [tab, setTab] = useState('Catalogue')
  const Vue = VUES[tab]

  return (
    <div className="app">
      <header className="header">
        <h1>Medina Market</h1>
        <nav>
          {ONGLETS.map((t) => (
            <button
              key={t}
              className={t === tab ? 'onglet actif' : 'onglet'}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <Vue />
      </main>
    </div>
  )
}

export default App
