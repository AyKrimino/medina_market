"""Crée les index nécessaires aux fonctionnalités F1-F6 (idempotent)."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db import produits, commandes, avis


def create_indexes():
    """Crée tous les index (sans échec si déjà existants)."""

    # F1 — catalogue : filtres + tri sur categorie / prix / tags / actif
    produits.create_index([("categorie", 1)])
    produits.create_index([("prix", 1)])
    produits.create_index([("tags", 1)])
    produits.create_index([("actif", 1)])

    # F2 — recherche plein texte sur le nom des produits
    produits.create_index([("nom", "text")])

    # F5 — historique client : filtre par client, statut, date
    commandes.create_index([("client_id", 1)])
    commandes.create_index([("statut", 1)])
    commandes.create_index([("date_commande", 1)])

    # F3 — avis d'un produit
    avis.create_index([("produit_id", 1)])

    print("Index créés avec succès.")


if __name__ == "__main__":
    create_indexes()
