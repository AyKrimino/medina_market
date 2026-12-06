import { useState } from 'react'
import { get, qs } from '../api.js'

// Frise chronologique des statuts d'une commande (F5)
function Timeline({ historique }) {
  return (
    <ul className="timeline">
      {(historique || []).map((h, i) => (
        <li key={i}>
          <b>{h.statut}</b> — {String(h.date).slice(0, 16).replace('T', ' ')}
        </li>
      ))}
    </ul>
  )
}

// Historique des commandes d'un client (F5)
export default function Client() {
  const [clientId, setClientId] = useState('')
  const [data, setData] = useState(null)
  const [detail, setDetail] = useState(null)
  const [erreur, setErreur] = useState('')
  const [chargement, setChargement] = useState(false)
  const [page, setPage] = useState(1)

  const charger = (p) => {
    setChargement(true)
    setErreur('')
    setDetail(null)
    setPage(p)
    get(`/api/clients/${encodeURIComponent(clientId)}/commandes${qs({ page: p, limit: 10 })}`)
      .then(setData)
      .catch((e) => (setData(null), setErreur(e.message)))
      .finally(() => setChargement(false))
  }

  // Clic sur une commande -> on va chercher le doc complet (avec historique)
  const ouvrir = (numero) => {
    setErreur('')
    get(`/api/commandes/${numero}`)
      .then(setDetail)
      .catch((e) => setErreur(e.message))
  }

  return (
    <div>
      <form
        className="filtres client-form"
        onSubmit={(e) => { e.preventDefault(); charger(1) }}
      >
        <input
          placeholder="Ex : C00001"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
        />
        <button className="btn">Voir mes commandes</button>
      </form>

      {chargement && <div className="loading">Chargement…</div>}
      {erreur && <div className="erreur">{erreur}</div>}

      {data && (
        <>
          <p className="meta">{data.total} commande(s)</p>
          {data.items.map((c) => (
            <div key={c.numero}>
              <div className="commande" onClick={() => ouvrir(c.numero)}>
                <span><b>{c.numero}</b> · {String(c.date_commande).slice(0, 10)}</span>
                <span className="statut">{c.statut}</span>
                <span>{c.montant_total} DT</span>
              </div>
              {detail && detail.numero === c.numero && (
                <Timeline historique={detail.historique_statuts} />
              )}
            </div>
          ))}
          <div className="pagination">
            <button className="btn neutre" disabled={page <= 1} onClick={() => charger(page - 1)}>Préc</button>
            <span>page {data.page}/{data.pages || 1}</span>
            <button className="btn neutre" disabled={page >= (data.pages || 1)} onClick={() => charger(page + 1)}>Suiv</button>
          </div>
        </>
      )}
    </div>
  )
}
