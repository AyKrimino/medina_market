"""Statistiques vendeur/admin (F6) : CA, tops, notes, chiffres globaux."""

from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status

from app.db import avis, clients, commandes, produits

router = APIRouter(prefix="/api/stats", tags=["stats"])

MAX_LIMIT = 50


def _limit(val: str) -> int:
    """Parse un query param limit (entier 1..50, sinon 400)."""
    if not val.isdigit() or not 1 <= int(val) <= MAX_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"limit doit être un entier entre 1 et {MAX_LIMIT}",
        )
    return int(val)


def _annee(val: str) -> int:
    """Parse une année (4 chiffres, 2024-2030, sinon 400)."""
    if not (val.isdigit() and len(val) == 4 and 2024 <= int(val) <= 2030):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="annee doit être un entier entre 2024 et 2030",
        )
    return int(val)


@router.get("/ca-mensuel")
def ca_mensuel(annee: str = Query("2025")):
    """CA mensuel des commandes livrées sur l'année (12 mois, 0 si vide)."""
    an = _annee(annee)
    pipeline = [
        {"$match": {
            "statut": {"$eq": "livree"},
            "date_commande": {"$gte": datetime(an, 1, 1), "$lt": datetime(an + 1, 1, 1)},
        }},
        {"$group": {
            "_id": {"$month": "$date_commande"},
            "ca": {"$sum": "$montant_total"},
            "nb": {"$sum": 1},
        }},
        {"$sort": {"_id": 1}},
    ]
    par_mois = {d["_id"]: d for d in commandes.aggregate(pipeline)}
    return [
        {
            "mois": mois,
            "ca": float(par_mois.get(mois, {}).get("ca", 0)),
            "nb": int(par_mois.get(mois, {}).get("nb", 0)),
        }
        for mois in range(1, 13)
    ]


@router.get("/top-produits")
def top_produits(limit: str = Query("10")):
    """Top produits en quantité vendue (toutes commandes sauf annulées)."""
    n = _limit(limit)
    pipeline = [
        {"$unwind": "$lignes"},
        {"$match": {"statut": {"$ne": "annulee"}}},
        {"$group": {
            "_id": "$lignes.produit_id",
            "nom": {"$first": "$lignes.nom"},
            "qte": {"$sum": "$lignes.quantite"},
        }},
        {"$sort": {"qte": -1}},
        {"$limit": n},
    ]
    return [
        {"produit_id": str(d["_id"]), "nom": d["nom"], "qte": d["qte"]}
        for d in commandes.aggregate(pipeline)
    ]


@router.get("/top-vendeurs")
def top_vendeurs(limit: str = Query("5")):
    """Top vendeurs par CA + commission (taux via $lookup vendeurs)."""
    n = _limit(limit)
    pipeline = [
        {"$unwind": "$lignes"},
        {"$match": {"statut": {"$ne": "annulee"}}},
        {"$group": {
            "_id": "$lignes.vendeur_id",
            "ca": {"$sum": {"$multiply": ["$lignes.prix_unitaire", "$lignes.quantite"]}},
        }},
        {"$lookup": {"from": "vendeurs", "localField": "_id", "foreignField": "_id", "as": "v"}},
        {"$unwind": {"path": "$v", "preserveNullAndEmptyArrays": True}},
        {"$addFields": {
            "ca": {"$round": ["$ca", 2]},
            "commission": {"$round": [
                {"$multiply": ["$ca", {"$ifNull": ["$v.taux_commission", 0]}]}, 2,
            ]},
        }},
        {"$sort": {"ca": -1}},
        {"$limit": n},
        {"$project": {
            "_id": 0, "vendeur_id": "$_id", "boutique": "$v.nom_boutique",
            "ca": 1, "commission": 1,
        }},
    ]
    return list(commandes.aggregate(pipeline))


@router.get("/note-moyenne")
def note_moyenne():
    """Note moyenne des avis par catégorie (avis -> produits)."""
    pipeline = [
        {"$lookup": {"from": "produits", "localField": "produit_id", "foreignField": "_id", "as": "p"}},
        {"$unwind": "$p"},
        {"$group": {
            "_id": "$p.categorie",
            "note_moyenne": {"$avg": "$note"},
            "nb_avis": {"$sum": 1},
        }},
        {"$sort": {"note_moyenne": -1}},
    ]
    return [
        {"categorie": d["_id"], "note_moyenne": round(d["note_moyenne"], 2), "nb_avis": d["nb_avis"]}
        for d in avis.aggregate(pipeline)
    ]


@router.get("/global")
def stats_global():
    """Chiffres globaux de la plateforme."""
    # CA et panier moyen sur les commandes livrées uniquement
    livrees = next(commandes.aggregate([
        {"$match": {"statut": {"$eq": "livree"}}},
        {"$group": {"_id": None, "ca": {"$sum": "$montant_total"}, "n": {"$sum": 1}}},
    ]), None) or {"ca": 0, "n": 0}

    ca_total = float(livrees["ca"])
    nb_livrees = int(livrees["n"])

    note = next(avis.aggregate([
        {"$group": {"_id": None, "m": {"$avg": "$note"}}},
    ]), None)

    return {
        "nb_produits": produits.count_documents({}),
        "nb_clients": clients.count_documents({}),
        "nb_commandes": commandes.count_documents({}),
        "ca_total": round(ca_total, 2),
        "panier_moyen": round(ca_total / nb_livrees, 2) if nb_livrees else 0.0,
        "note_moyenne_globale": round(note["m"], 2) if note else None,
    }
