import { useEffect, useState } from 'react'
import { get, qs } from '../api.js'

const CATEGORIES = ['Artisanat', 'Maison', 'Mode', 'Alimentation', 'Beauté', 'Électronique']
const TRIS = [
  ['recent', 'Plus récent'],
  ['prix_asc', 'Prix croissant'],
  ['prix_desc', 'Prix décroissant'],
  ['nom_asc', 'Nom A→Z'],
]

// Détail d'un produit + ses avis paginés (F3)
function Detail({ id, onClose }) {
  const [produit, setProduit] = useState(null)
  const [avis, setAvis] = useState(null)
  const [pageAvis, setPageAvis] = useState(1)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let vivant = true
    Promise.all([
      get(`/api/produits/${id}`),
      get(`/api/produits/${id}/avis${qs({ page: pageAvis, limit: 5 })}`),
    ])
      .then(([p, a]) => vivant && (setProduit(p), setAvis(a), setErreur('')))
      .catch((e) => vivant && setErreur(e.message))
    return () => { vivant = false }
  }, [id, pageAvis])

  if (erreur) return <div className="erreur">{erreur}</div>
  if (!produit || !avis) return <div className="loading">Chargement…</div>

  return (
    <div className="detail">
      <button className="btn neutre" onClick={onClose}>← Retour</button>
      <h2>{produit.nom}</h2>
      <p>{produit.description}</p>
      <p className="prix">{produit.prix} DT — stock : {produit.stock}</p>
      {/* caractéristiques : objet par catégorie, affiché tel quel */}
      <ul className="caracs">
        {Object.entries(produit.caracteristiques || {}).map(([k, v]) => (
          <li key={k}>{k} : {typeof v === 'object' ? JSON.stringify(v) : String(v)}</li>
        ))}
      </ul>
      <div className="avis">
        <h3>Avis ({avis.total})</h3>
        {avis.items.map((a) => (
          <div className="avis-item" key={a._id}>
            <b>{'★'.repeat(a.note)}{'☆'.repeat(5 - a.note)}</b> — {a.titre}
            <div>{a.commentaire}</div>
            <small>{a.client_id} · {String(a.date).slice(0, 16).replace('T', ' ')}</small>
          </div>
        ))}
        <div className="pagination">
          <button className="btn neutre" disabled={pageAvis <= 1} onClick={() => setPageAvis(pageAvis - 1)}>Préc</button>
          <span>page {avis.page}/{avis.pages || 1}</span>
          <button className="btn neutre" disabled={pageAvis >= (avis.pages || 1)} onClick={() => setPageAvis(pageAvis + 1)}>Suiv</button>
        </div>
      </div>
    </div>
  )
}

// Catalogue : recherche (F2), filtres (F1), pagination, clic -> détail (F3)
export default function Catalogue() {
  const [champs, setChamps] = useState({ q: '', categorie: '', prix_min: '', prix_max: '', tag: '', tri: 'recent' })
  const [filtres, setFiltres] = useState(champs)
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  const [sel, setSel] = useState(null)

  useEffect(() => {
    let vivant = true
    get(`/api/produits${qs({ ...filtres, page, limit: 12 })}`)
      .then((d) => vivant && (setData(d), setErreur('')))
      .catch((e) => vivant && setErreur(e.message))
    return () => { vivant = false }
  }, [filtres, page])

  const maj = (k) => (e) => setChamps({ ...champs, [k]: e.target.value })
  const appliquer = (e) => {
    e.preventDefault()
    setFiltres(champs)
    setPage(1)
    setSel(null)
  }

  return (
    <div>
      <form className="filtres" onSubmit={appliquer}>
        <input placeholder="Recherche…" value={champs.q} onChange={maj('q')} />
        <select value={champs.categorie} onChange={maj('categorie')}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input type="number" min="0" placeholder="Prix min" value={champs.prix_min} onChange={maj('prix_min')} />
        <input type="number" min="0" placeholder="Prix max" value={champs.prix_max} onChange={maj('prix_max')} />
        <input placeholder="Tag" value={champs.tag} onChange={maj('tag')} />
        <select value={champs.tri} onChange={maj('tri')}>
          {TRIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn">Rechercher</button>
      </form>

      {erreur && <div className="erreur">{erreur}</div>}
      {sel && <Detail id={sel} onClose={() => setSel(null)} />}
      {!data && !erreur && <div className="loading">Chargement…</div>}

      {data && (
        <>
          <div className="grille">
            {data.items.map((p) => (
              <div className="carte" key={p._id} onClick={() => setSel(p._id)}>
                <h3>{p.nom}</h3>
                <div className="prix">{p.prix} DT</div>
                <div className="meta">{p.categorie} · stock {p.stock}</div>
              </div>
            ))}
          </div>
          <div className="pagination">
            <button className="btn neutre" disabled={page <= 1} onClick={() => setPage(page - 1)}>Préc</button>
            <span>page {data.page}/{data.pages || 1} — {data.total} produits</span>
            <button className="btn neutre" disabled={page >= (data.pages || 1)} onClick={() => setPage(page + 1)}>Suiv</button>
          </div>
        </>
      )}
    </div>
  )
}
