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

- F5: customer order history + status tracking ✅ (implementé + vérifié le 2026-12-06, uvicorn port 8001)
  - GET /api/clients/{client_id}/commandes?page&limit&statut dans `clients.py` (whitelist {page, limit, statut}, statut sur liste blanche des 6 statuts, tri date_commande desc, index client_id + statut)
  - Items: numero, date_commande, statut, montant_total, lignes (nom/quantite/prix_unitaire seulement)
  - GET /api/commandes/{numero} dans `commandes.py`: document complet, 404 si absent, historique_statuts trié date asc (frise), ObjectId sérialisés en str
  - Résultats exacts:
    - /api/clients/C00002/commandes?limit=3 -> 200, total=6, pages=2, items=3
    - /api/clients/C00002/commandes?statut=livree&limit=3 -> 200, total=3
    - /api/clients/C99999/commandes -> 404 "Client non trouvé"
    - /api/clients/C00002/commandes?statut=bidon -> 400 "statut invalide"
    - bonus: ?foo=1 -> 400 "Paramètre invalide: foo"
    - /api/commandes/CMD-2024-000001 -> 200 (historique: en_attente -> payee -> expediee -> livree, asc)
    - /api/commandes/CMD-9999-999999 -> 404 "Commande non trouvée"
  - Fix: MongoDB interdit `lignes._id:0` en projection d'inclusion -> reshape des lignes en Python + `_id` converti en str
- F6: vendor/admin dashboard ✅ (nouveau `routers/stats.py` + 2 lignes dans `main.py`, vérifié le 2026-12-06)
  - GET /api/stats/ca-mensuel?annee (défaut 2025): 12 mois, $match livree + $month, annee validée 2024-2030 sinon 400
  - GET /api/stats/top-produits?limit (défaut 10, max 50 sinon 400): $unwind + $match sauf annulee + $group + $sort + $limit
  - GET /api/stats/top-vendeurs?limit (défaut 5): CA par vendeur (prix_unitaire*quantite, sauf annulee) + $lookup vendeurs -> {vendeur_id, boutique, ca, commission}
  - GET /api/stats/note-moyenne: $lookup avis->produits, $group par categorie -> {categorie, note_moyenne, nb_avis}
  - GET /api/stats/global: {nb_produits, nb_clients, nb_commandes, ca_total (livrees), panier_moyen, note_moyenne_globale}
  - Résultats exacts:
    - /api/stats/global -> 200: nb_produits=800, nb_clients=2000, nb_commandes=10002, ca_total=4008316.22, panier_moyen=588.25, note_moyenne_globale=3.87
    - /api/stats/ca-mensuel?annee=2025 -> 200: 12 mois, nb total=3063, ca total=1723306.89 — **identique à A2 de requetes.js** (12 mois, 3063 commandes livrées, mêmes CA/mois)
    - /api/stats/ca-mensuel?annee=1999 -> 400 (aussi annee=abc -> 400)
    - /api/stats/top-produits?limit=3 -> 200: Dattes Deglet Nour 250 g (75), Savon noir eucalyptus 2 kg (68), Ensemble enfant turquoise (66)
    - /api/stats/top-vendeurs?limit=5 -> 200: V056 Souk Sousse ca=355779.9 commission=28462.39 en tête
    - /api/stats/note-moyenne -> 200: Beauté 3.93 (733), Artisanat 3.90 (760), Maison 3.87 (702), Alimentation 3.86 (898), Mode 3.85 (1315), Électronique 3.80 (592)
    - bonus: /api/stats/top-produits?limit=999 -> 400

- Frontend React (Vite + React + CSS pur) ✅ (vérifié le 2026-12-06)
  - Scaffold `web/frontend` via `npm create vite -- --template react` + `npm install` (React 19, Vite 8)
  - `vite.config.js`: proxy `/api` -> http://localhost:8000 (fetch en relatif, pas d'URL codée en dur)
  - CORS backend: pas de changement, `FRONTEND_URL` non défini dans .env -> défaut `http://localhost:5173` déjà autorisé
  - Structure: `src/api.js` (helper `get()` + `qs()`, erreurs avec `.status`), `src/App.jsx` (header + 3 onglets en useState, pas de router)
  - `components/Catalogue.jsx` (130 l): recherche q + catégorie + prix min/max + tag + tri + pagination; clic carte -> panneau détail avec caractéristiques telles quelles + avis paginés (sous-composant `Detail`)
  - `components/Client.jsx`: input client_id + "Voir mes commandes", liste numero/date/statut/montant, clic -> frise `historique_statuts` (sous-composant `Timeline`)
  - `components/Admin.jsx` (100 l): KPIs globaux en cartes + 4 graphiques en barres horizontales CSS (largeur = % du max, aucune lib): CA mensuel 2025 (12 mois), top 5 produits, top 5 vendeurs, note moyenne par catégorie
  - Chaque composant < 120 lignes; états loading/erreur partout; labels en français
  - Vérification: `npm run build` ✅ sans erreur; `npm run lint` (oxlint) ✅ 0 warning
  - Non testé en dev server (volontairement — l'utilisateur lancera `npm run dev`)

- Documentation finale ✅ (2026-12-06)
  - `web/README.md` (62 l): prérequis, installation backend/frontend, base de données, liste des 12 routes avec params, choix techniques. Sans emoji.
  - `rapport/rapport.md`: section "## Partie 3 - Application web" ajoutée (architecture, index, sécurité, F1-F6, vérifications, note d'usage backup)

- Panneau "Passer une commande" dans l'onglet Client (F4 côté frontend) ✅ (vérifié 2026-12-07)
  - `Client.jsx` (195 l, sous-composant `CommandeForm`): recherche produit via /api/produits?q= (clic sur un résultat -> produit_id + nom + prix + stock), input quantité (défaut 1), lignes ajoutées dans une liste avec bouton Retirer, select paiement (4 modes), bouton "Valider la commande"
  - POST /api/commandes avec {client_id, lignes:[{produit_id, quantite}], paiement_mode} (prix jamais envoyés)
  - 201 -> affiche numero + montant_total + statut et rafraîchit la liste des commandes; 409 -> détail "Stock insuffisant pour ..."; 404 -> "Client ou produit non trouvé"; 400/422 -> détail de validation (detail de Pydantic formaté)
  - CSS: classe `.succes` ajoutée à App.css (seul autre fichier touché)
  - Vérification: `npm run build` OK, `npm run lint` 0 warning, 195 lignes < 200, dev server non lancé

## Next
- (terminé)
