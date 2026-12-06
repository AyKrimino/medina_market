from fastapi import APIRouter, Query, Request, Depends, HTTPException, status, Path
from typing import Optional, List, Dict, Any
from bson import ObjectId, errors as bson_errors

from app.db import produits, avis

router = APIRouter(prefix="/api/produits", tags=["produits"])

TRI_MAP: Dict[str, List] = {
    "prix_asc": [("prix", 1)],
    "prix_desc": [("prix", -1)],
    "nom_asc": [("nom", 1)],
    "recent": [("_id", -1)],
}

QUERY_KEYS_WHITELIST = {"page", "limit", "categorie", "prix_min", "prix_max", "tag", "en_stock", "tri", "q"}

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


def _valid_objectid(produit_id: str) -> ObjectId:
    """Valide un identifiant ObjectId (24 hex). Lève 400 si invalide."""
    try:
        return ObjectId(produit_id)
    except bson_errors.InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ID produit invalide",
        )


def _valider_pagination(page: int, limit: int, limit_max: int):
    """Valide les paramètres de pagination. Lève 400 si hors limites."""
    if page < 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="page doit être >= 1",
        )
    if limit < 1 or limit > limit_max:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"limit doit être compris entre 1 et {limit_max}",
        )


def _clean(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Rend le document sérializable en JSON (ObjectId -> str)."""
    for key, value in doc.items():
        if isinstance(value, ObjectId):
            doc[key] = str(value)
    doc.pop("score", None)
    return doc


@router.get("")
def catalogue(
    request: Request,
    _deps: None = Depends(validate_query_keys),
    page: int = Query(1),
    limit: int = Query(20),
    categorie: Optional[str] = None,
    prix_min: Optional[float] = None,
    prix_max: Optional[float] = None,
    tag: Optional[str] = None,
    en_stock: Optional[bool] = None,
    tri: str = Query("recent"),
    q: Optional[str] = None,
):
    """Catalogue des produits avec filtres, tri, pagination et recherche full-text (F1 + F2)."""

    _valider_pagination(page, limit, 100)

    if q is not None and len(q) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le texte de recherche doit faire au moins 2 caractères",
        )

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

    if q:
        filtre["$text"] = {"$search": q}

    # Tri : score de pertinence si recherche full-text, sinon tri classique
    if q:
        sort = [("score", {"$meta": "textScore"})]
        projection = {"score": {"$meta": "textScore"}}
    else:
        sort = TRI_MAP.get(tri, TRI_MAP["recent"])
        projection = None

    # Comptage avant pagination
    total = produits.count_documents(filtre)

    # Récupération paginée
    skip = (page - 1) * limit
    if projection:
        curseur = produits.find(filtre, projection).sort(sort).skip(skip).limit(limit)
    else:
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


@router.get("/{produit_id}")
def detail_produit(produit_id: str = Path(...)):
    """Détail d'un produit (F3). Retourne 404 si introuvable, 400 si ID invalide."""

    oid = _valid_objectid(produit_id)

    doc = produits.find_one({"_id": {"$eq": oid}})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produit non trouvé",
        )

    return _clean(doc)


@router.get("/{produit_id}/avis")
def avis_produit(
    request: Request,
    _deps: None = Depends(validate_query_keys),
    produit_id: str = Path(...),
    page: int = Query(1),
    limit: int = Query(10),
):
    """Avis paginés d'un produit (F3). 404 si produit inexistant, 400 si ID invalide."""

    _valider_pagination(page, limit, 50)

    oid = _valid_objectid(produit_id)

    # Vérifie que le produit existe
    if produits.count_documents({"_id": {"$eq": oid}}) == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produit non trouvé",
        )

    filtre = {"produit_id": {"$eq": oid}}

    total = avis.count_documents(filtre)

    skip = (page - 1) * limit
    curseur = avis.find(filtre).sort([("date", -1)]).skip(skip).limit(limit)
    items = [_clean(doc) for doc in curseur]

    pages = (total + limit - 1) // limit

    return {
        "page": page,
        "limit": limit,
        "total": total,
        "pages": pages,
        "items": items,
    }
