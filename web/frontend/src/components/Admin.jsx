import { useEffect, useState } from 'react'
import { get } from '../api.js'

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

// Une barre horizontale : largeur = % du max (CSS pur, pas de lib de graphique)
function Barre({ label, valeur, max, affiche }) {
  const pct = max > 0 ? Math.round((valeur / max) * 100) : 0
  return (
    <div className="barre-ligne">
      <span>{label}</span>
      <div className="barre-piste">
        <div className="barre-remplissage" style={{ width: `${pct}%` }} />
      </div>
      <span className="barre-valeur">{affiche}</span>
    </div>
  )
}

function Kpi({ libelle, valeur }) {
  return (
    <div className="kpi">
      <div className="valeur">{valeur}</div>
      <div className="libelle">{libelle}</div>
    </div>
  )
}

// Dashboard admin (F6) : KPIs + 4 graphiques en barres
export default function Admin() {
  const [stats, setStats] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    Promise.all([
      get('/api/stats/global'),
      get('/api/stats/ca-mensuel?annee=2025'),
      get('/api/stats/top-produits?limit=5'),
      get('/api/stats/top-vendeurs?limit=5'),
      get('/api/stats/note-moyenne'),
    ])
      .then(([global, ca, produits, vendeurs, notes]) => setStats({ global, ca, produits, vendeurs, notes }))
      .catch((e) => setErreur(e.message))
  }, [])

  if (erreur) return <div className="erreur">{erreur}</div>
  if (!stats) return <div className="loading">Chargement des statistiques…</div>

  const { global, ca, produits, vendeurs, notes } = stats
  const max = (liste, f) => Math.max(...liste.map(f), 1)
  const maxCa = max(ca, (m) => m.ca)
  const maxQte = max(produits, (p) => p.qte)
  const maxVentes = max(vendeurs, (v) => v.ca)
  const maxNote = max(notes, (n) => n.note_moyenne)

  return (
    <div>
      <div className="kpis">
        <Kpi libelle="Produits" valeur={global.nb_produits.toLocaleString('fr-FR')} />
        <Kpi libelle="Clients" valeur={global.nb_clients.toLocaleString('fr-FR')} />
        <Kpi libelle="Commandes" valeur={global.nb_commandes.toLocaleString('fr-FR')} />
        <Kpi libelle="CA livré (DT)" valeur={global.ca_total.toLocaleString('fr-FR')} />
        <Kpi libelle="Panier moyen (DT)" valeur={global.panier_moyen} />
        <Kpi libelle="Note moyenne" valeur={`${global.note_moyenne_globale} / 5`} />
      </div>

      <div className="bloc">
        <h2>Chiffre d'affaires mensuel 2025 (commandes livrées)</h2>
        {ca.map((m) => (
          <Barre key={m.mois} label={MOIS[m.mois - 1]} valeur={m.ca} max={maxCa}
            affiche={`${Math.round(m.ca).toLocaleString('fr-FR')} DT`} />
        ))}
      </div>

      <div className="bloc">
        <h2>Top 5 produits en quantité vendue</h2>
        {produits.map((p) => (
          <Barre key={p.produit_id} label={p.nom} valeur={p.qte} max={maxQte}
            affiche={`${p.qte} vendus`} />
        ))}
      </div>

      <div className="bloc">
        <h2>Top 5 vendeurs par CA (+ commission)</h2>
        {vendeurs.map((v) => (
          <Barre key={v.vendeur_id} label={v.boutique || v.vendeur_id} valeur={v.ca} max={maxVentes}
            affiche={`${Math.round(v.ca).toLocaleString('fr-FR')} DT`} />
        ))}
      </div>

      <div className="bloc">
        <h2>Note moyenne par catégorie</h2>
        {notes.map((n) => (
          <Barre key={n.categorie} label={n.categorie} valeur={n.note_moyenne} max={maxNote}
            affiche={`${n.note_moyenne} / 5 (${n.nb_avis})`} />
        ))}
      </div>
    </div>
  )
}
