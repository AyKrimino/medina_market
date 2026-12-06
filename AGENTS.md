# Medina Market — Project Rules for AI Agents

## Context
MongoDB project (database: `medina`). Existing deliverables: `partie1.js` (data cleaning), `requetes.js` (queries), `rapport/rapport.md`.
Now building: a web app (FastAPI + PyMongo + React).

## Current Phase
Check `PROGRESS.md` for what is done / what is next. Update it after every task.

## Code Style
- Python: functional where possible, small pure functions, no OOP unless truly needed.
- File length: keep files under 150 lines when sensible.
- Modular: routers per feature in `web/backend/app/routers/`, DB logic in `web/backend/app/db.py`, no business logic in `main.py`.
- Frontend: React (you know it), but keep it simple — no state library, just useState/useEffect.
- Comments in French (same style as `partie1.js` — casual, short).

## Project Structure (target)
web/
└── backend/
    ├── app/
    │   ├── main.py
    │   ├── db.py
    │   └── routers/
    │       ├── __init__.py
    │       ├── produits.py
    │       ├── commandes.py
    │       ├── clients.py
    │       └── vendeurs.py
    ├── scripts/
    │   └── create_indexes.py
    ├── .env.example
    └── requirements.txt
└── frontend/
    └── (React app)

## Database
- Local MongoDB at `mongodb://localhost:27017`, DB name `medina`.
- Never hardcode connection string in Python — read from `.env` via `os.getenv`.
- Collections: `vendeurs`, `produits`, `clients`, `commandes`, `avis`.

## Features to implement (from subject)
F1 Catalogue (pagination, filters, sort, index)
F2 Full-text search (text index, relevance sort)
F3 Product detail + paginated reviews
F4 Place order (atomic stock decrement, no overselling)
F5 Customer order history + status tracking
F6 Vendor/admin dashboard (monthly CA, top sales, avg rating, at least one chart)

## Security
- All user input validated with Pydantic (FastAPI).
- Never pass user input directly into MongoDB query operators (`$ne`, `$gt`, etc.).
- Use `{"field": {"$eq": value}}` for equality when input comes from user.
- Return proper HTTP codes: 400, 404, 409, 500.
- **Unknown query params must be rejected** (400), not silently ignored. FastAPI ignores unknown params by default — every router must validate against a whitelist and reject keys/values containing `$`, `[`, `]`.

## Indexes
- Create via `web/backend/scripts/create_indexes.py` (idempotent).
- Run once after DB setup.

## Git
- Commit after each working feature. Use `/git/commit-push` custom command.
- Never commit `.env`.
