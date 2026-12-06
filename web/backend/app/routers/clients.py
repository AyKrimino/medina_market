"""Historique des commandes d'un client (F5)."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Path, Query, Request, status

from app.db import clients, commandes

router = APIRouter(prefix="/api/clients", tags=["clients"])

WHITELIST = {"page", "limit", "statut"}
FORBIDDEN_CHARS = ("$", "[", "]", "{", "}")
STATUTS = {"en_attente", "payee", "expediee", "livree", "annulee", "retournee"}


def _valider_params(request: Request):
    """Rejette les paramètres inconnus ou à motifs d'injection (même pattern que produits)."""
    for key, value in request.query_params.multi_items():
        invalide = (
            key not in WHITELIST
            or any(c in key for c in FORBIDDEN_CHARS)
            or isinstance(value, dict)
            or any(c in value for c in FORBIDDEN_CHARS)
        )
        if invalide:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Paramètre invalide: {key}",
            )


@router.get("/{client_id}/commandes")
def commandes_client(
    request: Request,
    client_id: str = Path(...),
    page: int = Query(1),
    limit: int = Query(10),
    statut: Optional[str] = None,
):
    """Historique paginé des commandes d'un client, tri date_commande desc (F5)."""

    _valider_params(request)

    if page < 1 or limit < 1 or limit > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="page >= 1 et limit compris entre 1 et 100",
        )

    # Le client doit exister
    if clients.find_one({"_id": {"$eq": client_id}}) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client non trouvé")

    # Filtre statut (liste blanche, jamais d'opérateur MongoDB côté client)
    if statut is not None and statut not in STATUTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="statut invalide",
        )

    filtre = {"client_id": {"$eq": client_id}}
    if statut is not None:
        filtre["statut"] = {"$eq": statut}

    total = commandes.count_documents(filtre)

    # Projette seulement les champs vus par le frontend
    projection = {
        "numero": 1,
        "date_commande": 1,
        "statut": 1,
        "montant_total": 1,
        "lignes": 1,
    }
    skip = (page - 1) * limit
    curseur = (
        commandes.find(filtre, projection)
        .sort([("date_commande", -1)])
        .skip(skip)
        .limit(limit)
    )
    # Reshape des lignes : le frontend ne veut que nom + quantite + prix_unitaire
    items = []
    for doc in curseur:
        doc["_id"] = str(doc["_id"])
        doc["lignes"] = [
            {"nom": l.get("nom"), "quantite": l.get("quantite"), "prix_unitaire": l.get("prix_unitaire")}
            for l in doc.get("lignes", [])
        ]
        items.append(doc)

    return {
        "page": page,
        "limit": limit,
        "total": total,
        "pages": (total + limit - 1) // limit,
        "items": items,
    }
