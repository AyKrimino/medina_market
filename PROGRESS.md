# Progress

## Done
- Part 1: data cleaning (partie1.js) ✅
- Part 2: queries (requetes.js) ✅
- Part 3: backend skeleton + indexes ✅
- Router stubs created ✅
- F1: catalogue endpoint (pagination + filters + sort) ✅
  - GET /api/produits working: page/limit, categorie, prix_min/max, tag, en_stock, tri
  - Verified: total=800 (all), total=48 (Mode 100-200 desc), total=141 (en_stock+tag)
  - Sécurisation durcie: validate_query_keys rejette clés inconnues (400), valeurs dict (parse crochets Starlette) et caractères $ [ ] { } (400)

- F2: full-text search ✅ (implementé + vérifié le 2026-12-06, uvicorn port 8001)
  - GET /api/produits?q=<texte> (min 2 chars, sinon 400), "q" ajouté à QUERY_KEYS_WHITELIST
  - Tri par score de pertinence ($text + $meta textScore), `tri` ignoré quand q présent
  - Combiné aux filtres via le même filtre (categorie, prix, tag, en_stock)
  - Résultats exacts:
    - /api/produits?q=kilim&limit=3 -> 200, total=13, trié par pertinence (score 0.58)
    - /api/produits?q=k -> 400 "Le texte de recherche doit faire au moins 2 caractères"
    - /api/produits?q=kilim&categorie=Artisanat&limit=3 -> 200, total=13
- F3: produit detail + avis pagines ✅ (implementé + vérifié le 2026-12-06, uvicorn port 8001)
  - GET /api/produits/{id} -> produit complet avec "caracteristiques" tel quel, _id sérialisé en str
  - GET /api/produits/{id}/avis -> pagines (page/limit/total/pages/items), tries date desc, validate_query_keys réutilisé
  - Résultats exacts (id réel ca8c799f9b3be0919a3df019):
    - /api/produits/ca8c799f9b3be0919a3df019 -> 200
    - /api/produits/000000000000000000000000 -> 404 "Produit non trouvé"
    - /api/produits/abc -> 400 "ID produit invalide"
    - /api/produits/<id>/avis?page=1&limit=5 -> 200, items=5, total=7, pages=2
    - /api/produits/<id>/avis?limit=999 -> 400 "limit doit être compris entre 1 et 50"
    - bonus: /api/produits/<id>/avis?foo=1 -> 400 "Paramètre inconnu: foo"

## Next
- F4: place order (atomic stock decrement)
