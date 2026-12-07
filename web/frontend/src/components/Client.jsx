import { useState } from 'react'
import { get, qs } from '../api.js'

const MODES = ['carte_bancaire', 'e-dinar', 'paiement_a_la_livraison', 'virement']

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

// Panneau "Passer une commande" (F4)
function CommandeForm({ clientId, setClientId, onCreee }) {
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState([])
  const [produit, setProduit] = useState(null)
  const [quantite, setQuantite] = useState(1)
  const [lignes, setLignes] = useState([])
  const [paiement, setPaiement] = useState(MODES[0])
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState(null)

  // Recherche produit (F2) : clic sur un résultat pour remplir la ligne
  const chercher = (e) => {
    e.preventDefault()
    if (q.trim().length < 2) return
    get(`/api/produits${qs({ q: q.trim(), limit: 5 })}`)
      .then(setResultats)
      .catch((err) => setErreur(err.message))
  }

  const ajouterLigne = () => {
    if (!produit) return setErreur('Choisis un produit dans la recherche')
    if (!(Number(quantite) >= 1)) return setErreur('Quantité minimum 1')
    setLignes([...lignes, {
      produit_id: produit._id,
      nom: produit.nom,
      prix_unitaire: produit.prix,
      quantite: Number(quantite),
    }])
    setProduit(null); setQ(''); setResultats([]); setQuantite(1); setErreur('')
  }

  // POST /api/commandes : les prix sont recalculés côté serveur
  const valider = () => {
    setErreur('')
    setSucces(null)
    if (!clientId.trim()) return setErreur('Il manque le client_id')
    if (!lignes.length) return setErreur('Ajoute au moins une ligne')
    fetch('/api/commandes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId.trim(),
        lignes: lignes.map((l) => ({ produit_id: l.produit_id, quantite: l.quantite })),
        paiement_mode: paiement,
      }),
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          const detail = Array.isArray(json.detail)
            ? json.detail.map((d) => d.msg).join(', ')
            : json.detail || `Erreur ${res.status}`
          // 404 -> message fixe, 409 -> déjà "Stock insuffisant pour ..." dans le détail
          throw new Error(res.status === 404 ? 'Client ou produit non trouvé' : detail)
        }
        return json
      })
      .then((cmd) => {
        setSucces(cmd)
        setLignes([])
        onCreee() // on rafraîchit la liste juste en dessous
      })
      .catch((err) => setErreur(err.message))
  }

  // Bouton désactivé tant que le client ou les lignes manquent
  const incomplet = !clientId.trim() || !lignes.length

  return (
    <div className="bloc">
      <h2>Passer une commande</h2>
      <form className="filtres" onSubmit={chercher}>
        <input placeholder="Client : C00001" value={clientId} onChange={(e) => setClientId(e.target.value)} />
        <input placeholder="Rechercher un produit (min 2 car.)…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn neutre">Chercher</button>
      </form>

      {resultats.map((p) => (
        <div className="commande" key={p._id} onClick={() => { setProduit(p); setResultats([]) }}>
          <span>{p.nom}</span>
          <span>{p.prix} DT · stock {p.stock}</span>
        </div>
      ))}

      {produit && (
        <div className="filtres">
          <span><b>{produit.nom}</b> — {produit.prix} DT (stock {produit.stock})</span>
          <input type="number" min="1" value={quantite} autoFocus onChange={(e) => setQuantite(e.target.value)} />
          <button className="btn" type="button" onClick={ajouterLigne}>Ajouter la ligne</button>
        </div>
      )}

      {lignes.map((l, i) => (
        <div className="commande" key={i}>
          <span>{l.nom}</span>
          <span>× {l.quantite}</span>
          <span>{l.prix_unitaire} DT l'unité</span>
          <button className="btn neutre" type="button" onClick={() => setLignes(lignes.filter((_, j) => j !== i))}>Retirer</button>
        </div>
      ))}

      <div className="filtres">
        <select value={paiement} onChange={(e) => setPaiement(e.target.value)}>
          {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button className={incomplet ? 'btn neutre' : 'btn'} type="button" disabled={incomplet} onClick={valider}>Valider la commande</button>
      </div>
      {incomplet && <p className="meta" style={{ fontSize: 13, color: '#6b7280' }}>Cherche un produit, clique-le, puis clique sur Ajouter la ligne avant de valider.</p>}

      {erreur && <div className="erreur">{erreur}</div>}
      {succes && <div className="succes">Commande {succes.numero} créée — {succes.montant_total} DT ({succes.statut})</div>}
    </div>
  )
}

// Espace client : passer une commande (F4) + historique (F5)
export default function Client() {
  const [clientId, setClientId] = useState('')
  const [data, setData] = useState(null)
  const [detail, setDetail] = useState(null)
  const [erreur, setErreur] = useState('')
  const [chargement, setChargement] = useState(false)
  const [page, setPage] = useState(1)

  const charger = (p) => {
    // Format C00001 attendu : on bloque avant d'appeler l'API (pas de 404 pour rien)
    if (!/^C\d{5}$/.test(clientId.trim())) {
      setData(null)
      setDetail(null)
      setErreur('Format attendu : C00001')
      return
    }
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
      <CommandeForm clientId={clientId} setClientId={setClientId} onCreee={() => charger(1)} />

      <form className="filtres client-form" onSubmit={(e) => { e.preventDefault(); charger(1) }}>
        <span className="meta">Commandes de {clientId || '…'}</span>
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
