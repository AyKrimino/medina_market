import { useEffect, useState } from 'react'
import { get, qs } from '../api.js'

const MODES = ['carte_bancaire', 'e-dinar', 'paiement_a_la_livraison', 'virement']
const CLIENT_OK = /^C\d{5}$/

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

// Panneau "Passer une commande" (F4) : recherche debounce, lignes, validation
function CommandeForm({ clientId, setClientId, onCreee }) {
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState([])
  const [produit, setProduit] = useState(null)
  const [quantite, setQuantite] = useState(1)
  const [lignes, setLignes] = useState([])
  const [paiement, setPaiement] = useState(MODES[0])
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState(null)

  // Recherche produit avec debounce 300ms (F2)
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim().length < 2) return setResultats([])
      get(`/api/produits${qs({ q: q.trim(), limit: 5 })}`)
        .then((res) => setResultats(res.items || []))
        .catch((err) => setErreur(err.message))
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  const choisir = (p) => { setProduit(p); setQ(''); setResultats([]) }

  const ajouterLigne = () => {
    if (!produit || !(Number(quantite) >= 1)) return
    setLignes([...lignes, {
      produit_id: produit._id,
      nom: produit.nom,
      prix_unitaire: produit.prix,
      quantite: Number(quantite),
    }])
    setProduit(null)
    setQuantite(1)
  }

  // POST /api/commandes : les prix sont recalculés côté serveur
  const valider = () => {
    setErreur('')
    setSucces(null)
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
        setProduit(null) // clientId est conservé
        onCreee() // on rafraîchit la liste juste en dessous
      })
      .catch((err) => setErreur(err.message))
  }

  const ajouterOk = Boolean(produit) && Number(quantite) >= 1
  const validerOk = CLIENT_OK.test(clientId.trim()) && lignes.length > 0

  return (
    <div className="bloc">
      <h2>Passer une commande</h2>

      {/* 1. client */}
      <div className="filtres">
        <input placeholder="Client : C00001" value={clientId} onChange={(e) => setClientId(e.target.value)} />
      </div>

      {/* 2. recherche : la liste reste visible sous l'input tant qu'il y a des résultats */}
      <div className="filtres">
        <input placeholder="Rechercher un produit (min 2 car.)…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {resultats.map((p) => (
        <div className="commande" key={p._id} onClick={() => choisir(p)}>
          <span>{p.nom} — {p.prix} DT (stock {p.stock})</span>
        </div>
      ))}

      {/* 3. produit sélectionné */}
      {produit && <div className="commande"><span>Selected: <b>{produit.nom}</b> — {produit.prix} DT</span></div>}

      {/* 4. quantité + ajout, toujours affiché */}
      <div className="filtres">
        <input type="number" min="1" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
        <button className="btn" type="button" disabled={!ajouterOk} onClick={ajouterLigne}>Ajouter la ligne</button>
      </div>

      {/* 5. lignes de la commande */}
      {lignes.map((l, i) => (
        <div className="commande" key={i}>
          <span>{l.nom}</span>
          <span>× {l.quantite}</span>
          <span>{l.prix_unitaire} DT l'unité</span>
          <button className="btn neutre" type="button" onClick={() => setLignes(lignes.filter((_, j) => j !== i))}>Retirer</button>
        </div>
      ))}

      {/* 6-7. paiement + validation */}
      <div className="filtres">
        <select value={paiement} onChange={(e) => setPaiement(e.target.value)}>
          {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button className={validerOk ? 'btn' : 'btn neutre'} type="button" disabled={!validerOk} onClick={valider}>Valider la commande</button>
      </div>

      {/* 8-9. retours */}
      {succes && <div className="succes">Commande {succes.numero} créée — {succes.montant_total} DT</div>}
      {erreur && <div className="erreur">{erreur}</div>}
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
    if (!CLIENT_OK.test(clientId.trim())) {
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
