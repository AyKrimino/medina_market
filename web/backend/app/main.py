"""FastAPI app — point d'entrée de l'API Medina Market."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from app.db import client

# Charge les variables d'environnement (.env)
load_dotenv()

app = FastAPI(title="Medina Market API", version="0.1.0")

# CORS — autorise le frontend React en dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL", "http://localhost:5173")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inclure les routes (vide pour l'instant, rempli plus tard)
from app.routers import produits, commandes, clients, vendeurs, stats  # noqa: E402

app.include_router(produits.router)
app.include_router(commandes.router)
app.include_router(clients.router)
app.include_router(vendeurs.router)
app.include_router(stats.router)


@app.get("/health")
def health():
    """Vérifie que l'API et MongoDB répondent."""
    try:
        client.admin.command("ping")
        db_status = "ok"
    except Exception:  # pragma: no cover — dépend de l'état de MongoDB
        db_status = "error"
    return {"status": "ok", "database": db_status}
