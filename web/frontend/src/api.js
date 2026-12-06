// Petit helper : GET en relatif, renvoie le JSON.
// Lève une erreur avec .status si le serveur répond hors 2xx.
export async function get(path) {
  const res = await fetch(path)
  if (!res.ok) {
    let detail = ''
    try {
      detail = (await res.json()).detail || ''
    } catch {
      // corps non JSON, on garde juste le code
    }
    const err = new Error(detail || `Erreur ${res.status}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

// Construit une query string en sautant les params vides
export function qs(params) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== '' && v !== null && v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
  return parts.length ? `?${parts.join('&')}` : ''
}
