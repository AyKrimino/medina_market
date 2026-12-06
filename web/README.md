# Medina Market — application web

## Prérequis

- Python 3.12 ou plus
- Node 20 ou plus
- MongoDB installé et lancé en local (mongodb://localhost:27017)

## Backend

```bash
cd web/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/create_indexes.py
uvicorn app.main:app --reload
```

L'API tourne sur http://localhost:8000. La connexion à MongoDB se lit dans .env, jamais dans le code.

## Frontend

```bash
cd web/frontend
npm install
npm run dev
```

Le frontend tourne sur http://localhost:5173. Vite proxyfie /api vers le backend, donc les fetch sont en relatif.

## Base de données

- Import de la base medina : medina_market/import.sh
- Détection et correction des anomalies : partie1.js
- Requêtes de la partie 2 : requetes.js
- Index : web/backend/scripts/create_indexes.py (à lancer une fois après l'import)

## Routes API

- GET /health — vérifie l'API et MongoDB. Aucun paramètre.
- GET /api/produits — catalogue paginé, filtré et trié. Params : page, limit (max 100), categorie, prix_min, prix_max, tag, en_stock, tri (prix_asc, prix_desc, nom_asc, recent), q (recherche texte, min 2 caractères).
- GET /api/produits/{id} — détail d'un produit avec ses caractéristiques. Chemin : id (ObjectId 24 hex), 404 si absent, 400 si invalide.
- GET /api/produits/{id}/avis — avis du produit, du plus récent au plus ancien. Params : page, limit (max 50).
- POST /api/commandes — passe une commande. Corps : client_id, lignes (produit_id, quantite, taille optionnelle, max 10 lignes), paiement_mode (carte_bancaire, e-dinar, paiement_a_la_livraison, virement). Réponse 201, 404 si client ou produit absent, 409 si stock insuffisant.
- GET /api/commandes/{numero} — détail d'une commande avec historique_statuts trié. Chemin : numero (ex CMD-2024-000001).
- GET /api/clients/{id}/commandes — historique des commandes d'un client. Params : page, limit, statut (en_attente, payee, expediee, livree, annulee, retournee).
- GET /api/stats/global — produits, clients, commandes, CA livré, panier moyen, note moyenne. Aucun paramètre.
- GET /api/stats/ca-mensuel — CA mensuel des commandes livrées. Param : annee (2024 à 2030, défaut 2025).
- GET /api/stats/top-produits — produits les plus vendus en quantité. Param : limit (1 à 50, défaut 10).
- GET /api/stats/top-vendeurs — vendeurs classés par CA avec commission. Param : limit (1 à 50, défaut 5).
- GET /api/stats/note-moyenne — note moyenne des avis par catégorie. Aucun paramètre.

Toutes les routes renvoient 400 si un paramètre est inconnu ou invalide.

## Choix techniques

- FastAPI : léger, et la validation des corps de requête est faite par Pydantic.
- PyMongo : accès direct à MongoDB sans ORM, les requêtes restent lisibles.
- CORS : liste blanche d'origines (localhost:5173 par défaut) pour autoriser le frontend en développement.
- Validation stricte des paramètres (whitelist des clés, refus des caractères $ [ ] { }) pour éviter l'injection NoSQL.
