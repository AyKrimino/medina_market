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

- F4: place order (atomic stock decrement) ✅ (implementé + vérifié le 2026-12-06, uvicorn port 8001)
  - POST /api/commandes dans `web/backend/app/routers/commandes.py` (modèles Pydantic: client_id, lignes 1-10, paiement_mode Literal)
  - Prix toujours pris en base (jamais ceux du client), frais_livraison fixes à 8.0
  - numero = CMD-YYYY-NNNNNN via compteur atomique `counters` (_id="commande", $inc), initialisé sur la dernière séquence existante (010000)
  - Décrément atomique conditionnel `{"stock": {"$gte": q}}` + `$inc`, rollback complet ($inc +q, stock principal et variantes par taille) puis 409 si échec
  - Scénarios vérifiés (produits: A=ca8c799... stock 8, B=fe5961f... stock 120, Z=49f4b62... stock 0; client C00001):
    - a. 1× A -> 201 CMD-2026-010001 montant_total=50.0, stock A 8 -> 7 ✅
    - b. 999× A (stock 7) -> 409 "Stock insuffisant pour ...", stock A inchangé (7) ✅
    - c. 2 lignes (3× B OK, 1× Z stock 0) -> 409, stock B restauré 120 (jamais 117), Z inchangé 0 ✅
    - d. client C99999 -> 404 "Client non trouvé" ✅
    - e. lignes: [] -> 422 (Pydantic) ✅
    - bonus: produit_id "abc" -> 400; paiement_mode "bitcoin" -> 422 ✅
  - Document inscrit conforme au schéma existant (lignes avec sku/nom/categorie/vendeur_id/prix_unitaire, historique_statuts, paiement, livraison Aramex)
  - Note: un échec 409 consomme quand même un numéro de séquence (généré à l'étape 7 avant le stock) — trous possibles, jamais de doublon

## Next
- F5: customer order history + status tracking
- F6: vendor/admin dashboard (monthly CA, top sales, avg rating, chart)
