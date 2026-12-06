"""Connexion à MongoDB (base 'medina')."""

import os
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")

client = MongoClient(MONGO_URI)
db = client["medina"]

# Collections
vendeurs = db["vendeurs"]
produits = db["produits"]
clients = db["clients"]
commandes = db["commandes"]
avis = db["avis"]
