from fastapi import APIRouter, Query, Request, Depends, HTTPException, status
from typing import Optional, List, Dict, Any

from app.db import produits

router = APIRouter(prefix="/api/produits", tags=["produits"])

TRI_MAP: Dict[str, List] = {
    "prix_asc": [("prix", 1)],
    "prix_desc": [("prix", -1)],
    "nom_asc": [("nom", 1)],
    "recent": [("_id", -1)],
}

QUERY_KEYS_WHITELIST = {"page", "limit", "categorie", "prix_min", "prix_max", "tag", "en_stock", "tri"}

FORBIDDEN_CHARS = ("$", "[", "]", "{", "}")


def _has_forbidden_chars(text: str) -> bool:
    return any(c in text for c in FORBIDDEN_CHARS)


def validate_query_keys(request: Request):
    """Rejette les paramètres inconnus ou contenant des motifs d'injection MongoDB.

    Starlette peut parser `categorie[$ne]=x` soit avec la clé `categorie[$ne]`,
    soit avec la clé `categorie` et une valeur dict. Les deux cas sont rejetés.
    """
    for key, value in request.query_params.multi_items():
        if key not in QUERY_KEYS_WHITELIST:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Paramètre inconnu: {key}",
            )
        if _has_forbidden_chars(key):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Caractère interdit dans les paramètres",
            )
        # Starlette peut parser les crochets en valeur dict pour la clé whitelistée
        if isinstance(value, dict):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Caractère interdit dans les paramètres",
            )
        if _has_forbidden_chars(value):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Caractère interdit dans les paramètres",
            )


def _clean(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Rend le document sérializable en JSON (ObjectId -> str)."""
    doc["_id"] = str(doc["_id"])
    return doc


@router.get("")
def catalogue(
    request: Request,
    _deps: None = Depends(validate_query_keys),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    categorie: Optional[str] = None,
    prix_min: Optional[float] = None,
    prix_max: Optional[float] = None,
    tag: Optional[str] = None,
    en_stock: Optional[bool] = None,
    tri: str = Query("recent"),
):
    """Catalogue des produits avec filtres, tri et pagination (F1)."""

    # Construit le filtre champ par champ, jamais d'étalement des params.
    filtre: Dict[str, Any] = {}

    if categorie:
        filtre["categorie"] = {"$eq": categorie}

    if prix_min is not None or prix_max is not None:
        plage: Dict[str, float] = {}
        if prix_min is not None:
            plage["$gte"] = prix_min
        if prix_max is not None:
            plage["$lte"] = prix_max
        filtre["prix"] = plage

    if tag:
        filtre["tags"] = {"$eq": tag}

    if en_stock is True:
        filtre["stock"] = {"$gt": 0}

    # Tri
    sort = TRI_MAP.get(tri, TRI_MAP["recent"])

    # Comptage avant pagination
    total = produits.count_documents(filtre)

    # Récupération paginée
    skip = (page - 1) * limit
    curseur = produits.find(filtre).sort(sort).skip(skip).limit(limit)
    items = [_clean(doc) for doc in curseur]

    pages = (total + limit - 1) // limit  # ceil(total / limit)

    return {
        "page": page,
        "limit": limit,
        "total": total,
        "pages": pages,
        "items": items,
    }
