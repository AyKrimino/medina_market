#!/usr/bin/env bash
# Import du jeu de données Médina Market dans MongoDB
# Usage : ./import.sh                       (serveur local par défaut)
#         ./import.sh "mongodb+srv://utilisateur:motdepasse@cluster.xxxxx.mongodb.net"
# Prérequis : MongoDB Database Tools (mongoimport) installés.
set -e
URI="${1:-mongodb://localhost:27017}"
DIR="$(cd "$(dirname "$0")" && pwd)/data"
for c in vendeurs produits clients commandes avis; do
  echo ">> $c"
  mongoimport --uri "$URI" --db medina --collection "$c" --file "$DIR/$c.json" --jsonArray --drop
done
echo "Import terminé : base « medina »."
