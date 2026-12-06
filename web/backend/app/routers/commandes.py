from datetime import datetime, timezone
from typing import List, Optional, Tuple, Literal

from fastapi import APIRouter, HTTPException, Path, status
from pydantic import BaseModel, Field
from bson import ObjectId, errors as bson_errors
from pymongo import ReturnDocument

from app.db import clients, commandes, produits

router = APIRouter(prefix="/api/commandes", tags=["commandes"])

FRAIS_LIVRAISON = 8.0


# ---------- Schémas Pydantic (validation de toute l'entrée client) ----------

class LigneIn(BaseModel):
    produit_id: str
    quantite: int = Field(..., ge=1)
    taille: Optional[str] = None


class CommandeIn(BaseModel):
    client_id: str = Field(..., min_length=1)
    lignes: List[LigneIn] = Field(..., min_length=1, max_length=10)
    paiement_mode: Literal[
        "carte_bancaire", "e-dinar", "paiement_a_la_livraison", "virement"
    ]


# ---------- Petits helpers ----------

def _objectid(val: str) -> ObjectId:
    """Valide un identifiant produit (24 hex). Lève 400 sinon."""
    try:
        return ObjectId(val)
    except bson_errors.InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="produit_id invalide",
        )


def _numero_commande() -> str:
    """Génère CMD-YYYY-NNNNNN via un compteur atomique ($inc) dans counters."""
    col = commandes.database["counters"]
    # Initialisation : reprend la dernière séquence existante (zéro doublon)
    dernier = list(commandes.find({}, {"numero": 1}).sort([("numero", -1)]).limit(1))
    seq0 = int(dernier[0]["numero"].rsplit("-", 1)[1]) if dernier else 0
    col.update_one({"_id": {"$eq": "commande"}}, {"$setOnInsert": {"seq": seq0}}, upsert=True)
    doc = col.find_one_and_update(
        {"_id": {"$eq": "commande"}},
        {"$inc": {"seq": 1}},
        return_document=ReturnDocument.AFTER,
    )
    annee = datetime.now(timezone.utc).year
    return f"CMD-{annee}-{doc['seq']:06d}"


# Rollback : on remet en arbre TOUS les $inc réussis, dans l'ordre inverse.
# `decrements` = (oid, quantite, taille) pour le stock principal,
# `variantes_dec` = (oid, quantite, taille) pour les variantes réellement décrémentées.
def _annuler_decrements(
    decrements: List[Tuple[ObjectId, int, Optional[str]]],
    variantes_dec: List[Tuple[ObjectId, int, str]],
) -> None:
    for oid, q, _ in reversed(decrements):
        produits.update_one({"_id": oid}, {"$inc": {"stock": q}})
    for oid, q, taille in reversed(variantes_dec):
        produits.update_one(
            {"_id": oid, "variantes.taille": {"$eq": taille}},
            {"$inc": {"variantes.$[v].stock": q}},
            array_filters=[{"v.taille": {"$eq": taille}}],
        )


# ---------- Route ----------

@router.post("", status_code=status.HTTP_201_CREATED)
def passer_commande(cmd: CommandeIn):
    """Passe une commande avec décrément atomique du stock (F4). Jamais de survente."""

    # 1. Le client doit exister
    client = clients.find_one({"_id": {"$eq": cmd.client_id}})
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client non trouvé")

    # 2-3. Produits : ObjectId valide + présent en base
    oids: List[ObjectId] = []
    for ligne in cmd.lignes:
        oid = _objectid(ligne.produit_id)
        oids.append(oid)

    docs = {str(d["_id"]): d for d in produits.find({"_id": {"$in": oids}})}
    for oid in oids:
        if str(oid) not in docs:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit non trouvé")

    # 4-6. Montants calculés depuis les prix de la base (jamais ceux du client)
    lignes_doc = []
    sous_total = 0.0
    for ligne, oid in zip(cmd.lignes, oids):
        doc = docs[str(oid)]
        prix = float(doc["prix"])
        sous_total += prix * ligne.quantite
        lignes_doc.append({
            "produit_id": oid,
            "sku": doc["sku"],
            "nom": doc["nom"],
            "categorie": doc["categorie"],
            "vendeur_id": doc["vendeur_id"],
            "quantite": ligne.quantite,
            "prix_unitaire": prix,
        })
    montant_total = sous_total + FRAIS_LIVRAISON

    # 7. Numéro de commande séquentiel atomique
    numero = _numero_commande()
    now = datetime.now(timezone.utc)

    # 8. Décrément atomique conditionnel + rollback complet si échec (jamais de survente)
    decrements: List[Tuple[ObjectId, int, Optional[str]]] = []
    variantes_dec: List[Tuple[ObjectId, int, str]] = []
    for ligne, oid in zip(cmd.lignes, oids):
        res = produits.update_one(
            {"_id": oid, "stock": {"$gte": ligne.quantite}},
            {"$inc": {"stock": -ligne.quantite}},
        )
        if res.modified_count == 0:
            # Stock insuffisant ou produit disparu : on restaure les lignes précédentes
            _annuler_decrements(decrements, variantes_dec)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock insuffisant pour {ligne.produit_id}",
            )
        decrements.append((oid, ligne.quantite, ligne.taille))

        # Variante (taille) : même motif conditionnel, que si le produit en a et qu'une taille est envoyée
        if ligne.taille and docs[str(oid)].get("variantes"):
            resv = produits.update_one(
                {
                    "_id": oid,
                    "variantes": {"$elemMatch": {
                        "taille": {"$eq": ligne.taille},
                        "stock": {"$gte": ligne.quantite},
                    }},
                },
                {"$inc": {"variantes.$[v].stock": -ligne.quantite}},
                array_filters=[{"v.taille": {"$eq": ligne.taille}}],
            )
            if resv.modified_count == 0:
                _annuler_decrements(decrements, variantes_dec)
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Stock insuffisant pour {ligne.produit_id}",
                )
            variantes_dec.append((oid, ligne.quantite, ligne.taille))

    # 9. Document de commande (schéma identique aux données existantes)
    adresses = client.get("adresses") or [{}]
    adresse = adresses[0]
    doc_cmd = {
        "numero": numero,
        "client_id": cmd.client_id,
        "date_commande": now,
        "statut": "en_attente",
        "lignes": lignes_doc,
        "sous_total": sous_total,
        "frais_livraison": FRAIS_LIVRAISON,
        "montant_total": montant_total,
        "historique_statuts": [{"statut": "en_attente", "date": now}],
        "paiement": {"mode": cmd.paiement_mode, "date": now},
        "livraison": {
            "adresse": {k: adresse.get(k) for k in ("rue", "ville", "gouvernorat", "code_postal")},
            "transporteur": "Aramex",
            "date_expedition": None,
            "date_livraison": None,
        },
    }

    try:
        resultat = commandes.insert_one(doc_cmd)
    except Exception:
        # Échec d'insertion : on restitue les stocks décrémentés
        _annuler_decrements(decrements, variantes_dec)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Enregistrement de la commande impossible",
        )

    # 10. Réponse 201
    return {
        "numero": numero,
        "montant_total": montant_total,
        "statut": "en_attente",
        "_id": str(resultat.inserted_id),
    }


# ---------- F5 : détail d'une commande ----------

@router.get("/{numero}")
def detail_commande(numero: str = Path(...)):
    """Commande complète par son numero. 404 si absente.

    historique_statuts est trié date asc pour l'affichage en frise chronologique.
    """
    doc = commandes.find_one({"numero": {"$eq": numero}})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Commande non trouvée",
        )

    # Sérialise les ObjectId (le reste est déjà JSON-safe : str, datetime, nombre)
    doc["_id"] = str(doc["_id"])
    for ligne in doc.get("lignes", []):
        if isinstance(ligne.get("produit_id"), ObjectId):
            ligne["produit_id"] = str(ligne["produit_id"])

    doc.get("historique_statuts", []).sort(key=lambda h: h["date"])
    return doc
