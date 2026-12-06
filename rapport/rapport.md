# Projet MongoDB - Médina Market

## Partie 1 - Import, exploration et qualité des données

### 1.1 Import

J'ai importé la base medina avec le script fourni ./import.sh, sur un MongoDB local.
Les 5 fichiers ont été importés sans erreur.

Nombre de documents par collection (vérifié avec countDocuments) :
- vendeurs : 60
- produits : 800
- clients : 2001
- commandes : 10000
- avis : 5000

Total : 17861 documents, ce qui correspond à ce qui est demandé dans le sujet.

### 1.2 Exploration du schéma

J'ai utilisé mongosh avec $exists, $type et distinct pour décrire chaque collection.

**vendeurs (60 documents)**

Champs toujours présents : _id, nom_boutique, categories, adresse, contact, date_inscription, certifie, taux_commission.
Champ facultatif : reseaux_sociaux, présent seulement dans 17 documents sur 60.
Types : _id est une chaîne (par exemple "V001"), categories est un tableau, taux_commission est un double, date_inscription est une date, certifie est un booléen.
Champs imbriqués : adresse contient rue, ville, gouvernorat, code_postal et localisation (GeoJSON de type Point), contact contient email et telephone.
Valeurs distinctes : 6 catégories, 14 villes, 13 gouvernorats.

**produits (800 documents)**

Champs toujours présents : _id, sku, nom, categorie, sous_categorie, vendeur_id, prix, stock, actif, tags, caracteristiques, evaluation.
Champs facultatifs : images (413 documents), variantes (195 documents, uniquement pour la catégorie Mode), promotion (194 documents).
Les caracteristiques changent selon la catégorie : par exemple Alimentation a poids_g, bio, origine, conservation_jours ; Électronique a marque et garantie_mois ; Artisanat a matiere, origine, fait_main, piece_unique et dimensions_cm (objet imbriqué). C'est ce qui montre que le schéma est flexible.
variantes est un tableau d'objets {taille, couleur, stock}.
promotion est un objet {pourcentage, date_fin}.
evaluation est un objet {moyenne, nb_avis} : c'est une valeur dénormalisée, recopiée dans le produit.
Anomalie repérée : 6 produits ont un prix stocké en chaîne de caractères au lieu d'un double (voir 1.3).

**clients (2001 documents)**

Champs toujours présents : _id, prenom, nom, email, adresses, fidelite, preferences, date_inscription.
Champ facultatif : telephone, présent dans 1485 documents (donc absent dans 516).
Champs imbriqués : adresses est un tableau de 1 à 3 objets (rue, ville, gouvernorat, code_postal, localisation GeoJSON, libelle, par_defaut), fidelite contient niveau et points, preferences contient categories (tableau) et newsletter (booléen).
Valeurs distinctes : 3 niveaux de fidélité (bronze 1022, argent 614, or 365), 6 catégories préférées.
Remarque : le champ newsletter est dans preferences, pas dans fidelite.

**commandes (10000 documents)**

Tous les champs sont présents dans les 10000 documents : _id, numero, client_id, date_commande, statut, lignes, sous_total, frais_livraison, montant_total, historique_statuts, paiement, livraison.
_id est un ObjectId (contrairement à vendeurs et clients qui utilisent des chaînes).
lignes est un tableau de 1 à 5 objets (produit_id, sku, nom, categorie, vendeur_id, quantite, prix_unitaire). Le nom et le prix du produit sont recopiés au moment de l'achat.
historique_statuts est un tableau d'objets {statut, date}.
paiement est un objet {mode, date}, livraison est un objet {adresse, transporteur, date_expedition, date_livraison}.
Valeurs distinctes : 6 statuts (en_attente, payee, expediee, livree, annulee, retournee), 4 modes de paiement, 4 transporteurs.
Anomalie à vérifier : 1282 commandes ont montant_total différent de sous_total + frais_livraison (détail en 1.3).

**avis (5000 documents)**

Champs toujours présents : _id, produit_id, client_id, commande_id, note, titre, commentaire, date, achat_verifie, votes_utiles.
Champ facultatif : reponse_vendeur, présent dans 258 avis seulement.
Types : produit_id et commande_id sont des ObjectId, client_id est une chaîne (comme clients._id), note est un entier, date est une date, reponse_vendeur est un objet {texte, date}.
Notes de 1 à 5, aucune valeur hors bornes (1: 85, 2: 405, 3: 1195, 4: 1718, 5: 1597).
Aucun doublon sur le triplet (produit_id, client_id, commande_id).

### 1.3 Anomalies trouvées et corrigées

J'ai trouvé 5 types d'anomalies. Pour chacune, j'ai écrit la requête de détection et la requête de correction dans le fichier partie1.js.

**A1. Type incorrect : prix en chaîne de caractères (produits)**
Certains produits avaient leur prix stocké en texte au lieu d'un nombre.
Détection : db.produits.countDocuments({prix: {$type: "string"}}) -> 6 documents.
Correction : j'ai remplacé la virgule par un point puis converti avec $toDouble.
Après correction, il reste 0 document.

**A2. Valeur impossible : stock négatif (produits)**
3 produits avaient un stock négatif, ce qui n'est pas possible.
Détection : db.produits.countDocuments({stock: {$lt: 0}}) -> 3 documents.
Correction : db.produits.updateMany({stock: {$lt: 0}}, {$set: {stock: 0}}).
Après correction, il reste 0.

**A3. Doublon : email en double (clients)**
Le client C02001 était une copie exacte de C00358 (même nom, même email, même adresse, même téléphone).
Détection : agrégation $group sur email puis $match n > 1 -> 1 groupe de doublons.
Correction : j'ai supprimé C02001. Avant, j'ai vérifié qu'aucune commande ni aucun avis ne pointait vers lui (0 référence). Par sécurité, le script prévoit quand même de migrer les références au cas où.
Après correction, il n'y a plus de doublon.

**A4. Document contradictoire : montant_total faux (commandes)**
1175 commandes avaient un montant_total différent de sous_total + frais_livraison. J'ai vérifié que sous_total était toujours correct (0 erreur sur sous_total par rapport à la somme des lignes), donc le problème venait seulement de montant_total.
Détection : db.commandes.countDocuments({$expr: {$gt: [{$abs: {$subtract: ["$montant_total", {$add: ["$sous_total", "$frais_livraison"]}]}}, 0.01]}}) -> 1175 documents.
Correction : updateMany avec un pipeline qui recalcule montant_total = sous_total + frais_livraison.
Après correction, il reste 0.

**A5. Document contradictoire : livree sans date de livraison (commandes)**
5 commandes avaient le statut livree mais pas de livraison.date_livraison.
Détection : db.commandes.countDocuments({statut: "livree", "livraison.date_livraison": {$exists: false}}) -> 5 documents.
Correction : j'ai récupéré la date de l'événement livree dans historique_statuts et je l'ai recopiée dans livraison.date_livraison. Si l'historique n'avait pas la date, le script aurait remis le statut à expediee.
Après correction, il reste 0.

### 1.4 Questions sur le modèle

**Pourquoi les lignes sont imbriquées et pourquoi on recopie nom et prix ?**

Parce qu'une ligne n'existe pas toute seule, elle fait toujours partie d'une commande. Les mettre dedans évite de faire des jointures. On recopie le nom et le prix parce qu'une commande est une preuve d'achat : si le prix change plus tard, le client doit toujours voir ce qu'il a payé.

**Pourquoi les avis sont dans une collection séparée ?**

Parce qu'un produit peut avoir beaucoup d'avis (5000 avis pour 800 produits), le document produit grossirait trop. Et on lit les avis depuis plusieurs endroits (fiche produit, espace client), donc une collection à part est plus pratique et plus facile à paginer.

**evaluation est dénormalisé : avantages, risques, comment le maintenir ?**

Avantage : on a la note moyenne directement dans le produit, sans jointure. Risque : si on oublie de la mettre à jour quand un avis change, la note devient fausse. Pour la maintenir, soit on la met à jour à chaque nouvel avis, soit on relance une agrégation de temps en temps (comme la requête A12). J'ai vérifié : dans notre base il n'y a pas d'écart pour l'instant.

**Proposez une amélioration du modèle.**

Je propose de garder les 5 derniers avis directement dans le produit (champ derniers_avis), en faisant un $push + $slice quand un avis est créé. La fiche produit s'affiche alors en une seule lecture, et tous les avis restent dans la collection avis pour la pagination.

## Partie 2 - Requêtes

Toutes les requêtes sont dans le fichier requetes.js, commentées, et exécutées après les corrections de la partie 1.

### Niveau 1 - Recherche

R1 : les 10 produits d'artisanat actifs les plus chers, triés par prix décroissant. Résultat : tapis et kilims entre 1080 et 2154 DT.

R2 : nombre de clients ayant au moins une adresse à Sfax. Résultat : 311.

R3 : produits en stock, prix entre 50 et 150 DT, avec le tag "fait main", triés du moins cher au plus cher. Résultat : 51 produits.

R4 : nombre de commandes livrées en décembre 2025. Résultat : 776.

R5 : articles de mode disponibles en taille XL avec au moins 5 pièces, en affichant seulement la variante concernée avec $elemMatch (en filtre et en projection). Résultat : 96 produits.

R6 : nombre de produits portant à la fois les tags "fait main" et "cadeau" (avec $all). Résultat : 55.

R7 : nombre de clients sans numéro de téléphone. Résultat : 516 (ce qui correspond à 2001 - 1485 clients avec téléphone trouvés en 1.2).

R8 : produits dont le nom contient "kilim", sans tenir compte de la casse (regex avec $options "i"). Résultat : 13 produits.

R9 : nombre de commandes avec au moins 4 lignes. J'utilise "lignes.3": {$exists: true} pour tester s'il y a au moins 4 éléments. Résultat : 1174.

R10 : les 5 clients de niveau "or" abonnés à la newsletter qui ont le plus de points (le champ newsletter est dans preferences.newsletter). Résultat : Aziz Gharbi (4136 pts), Amira Ben Ali (3045), Rania Masmoudi (3029), Nadia Trabelsi (2417), Amine Dridi (2308).

### Niveau 2 - Mises à jour

U1 : augmenter de 5% le prix des produits Samsung. Le prix est stocké dans caracteristiques.marque (surtout pour l'électronique). La mise à jour utilise un pipeline d'agrégation avec $multiply et $round. Résultat : 13 produits modifiés.

U2 : ajouter le tag "promo-ete" aux produits remisés d'au moins 30%, sans doublon de tag. J'utilise $addToSet qui n'ajoute pas si le tag est déjà présent. Résultat : 72 produits taggés.

U3 : annuler les commandes en_attente depuis plus de 30 jours (date de référence 30/06/2026, donc avant le 31/05/2026). La mise à jour change le statut et ajoute un événement "annulee" dans historique_statuts avec $push. Résultat : 335 commandes annulées.

U4 : créer le vendeur V061 s'il n'existe pas, sinon le mettre à jour, en une seule requête. J'utilise updateOne avec upsert: true. Le champ date_inscription n'est ajouté qu'à la création avec $setOnInsert (comme ça on ne l'écrase pas si on relance la requête). Résultat : créé (matched 0, inserted 1).

U5 : retirer les promotions expirées au 30/06/2026 avec $unset sur promotion. Résultat : 80 produits nettoyés.

U6 : retirer une pièce du stock de la variante M d'un article de mode et du stock total, en une seule requête. J'utilise $inc avec arrayFilters pour cibler la bonne variante dans le tableau. Exemple : stock total 55 -> 54 et variante M 23 -> 22.

### Niveau 3 - Agrégations

A1 : nombre de produits et prix moyen par catégorie. Total = 800 produits. Électronique a le prix moyen le plus élevé (1334.83 DT), Alimentation le plus bas (36.5 DT).

A2 : chiffre d'affaires mensuel de 2025 (commandes livrées). Décembre est de loin le meilleur mois (447901.96 DT sur 776 commandes), suivi de mars (169988.85) et avril (158647.89).

A3 : top 10 des produits les plus vendus en quantité. Premier : Dattes Deglet Nour 250 g avec 79 unités vendues.

A4 : CA et commission des 5 meilleurs vendeurs, avec $lookup vers vendeurs. Le mieux classé est V056 (Souk Sousse) avec 413028.3 DT de CA. La commission est calculée en multipliant le CA par le taux_commission du vendeur (ex : V003 a un taux plus élevé, donc 44607 DT de commission pour 297385 DT de CA).

A5 : panier moyen par niveau de fidélité (commandes livrées). Les clients or ont un panier moyen de 1062.74 DT, les argent 433.12 DT, les bronze 207.07 DT. Donc plus le client est fidèle, plus il dépense.

A6 : note moyenne et nombre d'avis par catégorie (avec $lookup avis -> produits). Les notes sont toutes entre 3.8 et 3.93, Beauté est en tête.

A7 : délai moyen de livraison en jours par transporteur (calculé avec $subtract puis $divide par 24h). Rapid-Poste est le plus lent (7.86 jours), Aramex le plus rapide (4.73 jours).

A8 : répartition des produits par tranche de prix avec $bucket. Total = 800. 223 produits sous 50 DT, 176 entre 50 et 100 DT, etc.

A9 : produits "cadeau" actifs. Avec $facet, on calcule en une seule requête le total (247), la répartition par catégorie et la répartition par tranche de prix.

A10 : clients qui n'ont jamais commandé. J'utilise distinct("client_id") sur commandes puis $nin sur clients. Résultat : 48 clients.

A11 : taux d'annulation par mode de paiement. Le paiement à la livraison a un taux de 19.02% (755 sur 3969), beaucoup plus élevé que les autres (autour de 7.6-7.8%). Conclusion : le paiement à la livraison est le mode le plus risqué, sans doute parce que le client peut changer d'avis à la réception.

A12 : vérification que evaluation.moyenne et evaluation.nb_avis correspondent bien aux avis réels. J'utilise $lookup + $project + $match pour compter les écarts. Résultat : 0 écart, la dénormalisation est à jour.

A13 : les 3 mois les plus actifs toutes années confondues. Mois 4 (avril) : 1518 commandes, mois 12 (décembre) : 1461, mois 3 (mars) : 1396. Donc le printemps et les fêtes de fin d'année sont les périodes les plus chargées.

### Plans d'exécution (explain)

J'ai lancé explain("executionStats") sur trois requêtes représentatives (R1, R8, A2). Les captures sont dans le dossier rapport (explain_R1.png, explain_R8.png, explain_A2.png).
- R1 : COLLSCAN sur produits, avec un SORT en mémoire. Pour l'instant il n'y a pas d'index sur categorie + prix, donc MongoDB lit tous les documents. Les index seront ajoutés dans la partie 3.
- R8 : COLLSCAN à cause du regex insensible à la casse. Un index texte serait plus adapté.
- A2 : COLLSCAN sur commandes. Acceptable pour 10000 documents, mais à optimiser avec un index sur statut + date_commande.

## Partie 3 - Application web

L'application est une API FastAPI connectée à MongoDB avec PyMongo, et un frontend React monté avec Vite. Côté frontend il y a 3 onglets : Catalogue, Client et Admin, gérés avec un simple useState, sans router. Le frontend appelle l'API en relatif (/api/...), Vite proxyfie vers le backend.

### Index créés

J'ai créé les index avec le script web/backend/scripts/create_indexes.py (idempotent, le relancer ne duplique rien) :
- produits : categorie, prix, tags, actif, pour les filtres du catalogue.
- produits : index texte sur nom, pour la recherche full-text.
- commandes : client_id, statut, date_commande, pour l'historique client et le CA mensuel.
- avis : produit_id, pour les avis d'une fiche produit.

### Sécurité

- La chaîne de connexion MongoDB est dans le fichier .env, jamais dans le code (os.getenv).
- Validation stricte avec Pydantic sur les corps de requête : 1 à 10 lignes, quantité au minimum 1, modes de paiement limités aux 4 valeurs de la base.
- Whitelist des query params : chaque route rejette en 400 les clés inconnues et les caractères $ [ ] { }.
- Toutes les valeurs venues du client passent par {"champ": {"$eq": valeur}}. Aucun opérateur Mongo ($ne, $gt, ...) n'est construit à partir de l'entrée utilisateur.
- Test d'injection : GET /api/produits?categorie[$ne]=x renvoie 400.

### F1 — Catalogue

Endpoint /api/produits avec pagination (page, limit, max 100), filtres (categorie, prix_min, prix_max, tag, en_stock) et tri (prix_asc, prix_desc, nom_asc, recent).

### F2 — Recherche full-text

Le même endpoint accepte un paramètre q. La recherche passe par $text et le tri par pertinence par $meta textScore, le tri classique est ignoré quand q est présent. q doit faire au moins 2 caractères, sinon 400. Combinable avec les filtres : q=kilim&categorie=Artisanat renvoie bien les produits des deux.

### F3 — Fiche produit et avis

GET /api/produits/{id} retourne le produit complet avec ses caractéristiques, qui changent selon la catégorie, donc le frontend les affiche telles quelles. GET /api/produits/{id}/avis retourne les avis paginés (page, limit max 50), du plus récent au plus ancien.

### F4 — Commande

POST /api/commandes. Les prix sont recalculés depuis la base, jamais pris dans le corps de la requête. Le stock est décrémenté de façon atomique : le filtre conditionnel {"stock": {"$gte": quantite}} est associé à $inc, donc si le filtre ne matche pas il n'y a pas assez de stock et rien n'est modifié, ce qui rend la survente impossible. Si une ligne de la commande échoue, tous les décréments déjà faits sont remis en arbre ($inc en positif), puis le serveur renvoie 409 avec le détail "Stock insuffisant pour ...". Le numéro de commande CMD-YYYY-NNNNNN vient d'un compteur atomique dans la collection counters ($inc à chaque commande).

### F5 — Historique client

GET /api/clients/{id}/commandes avec pagination et filtre statut (6 statuts possibles), trié du plus récent au plus ancien. GET /api/commandes/{numero} retourne la commande complète avec historique_statuts trié par date, pour afficher une frise chronologique.

### F6 — Dashboard

5 endpoints : /api/stats/global, /api/stats/ca-mensuel?annee=YYYY, /api/stats/top-produits, /api/stats/top-vendeurs et /api/stats/note-moyenne. L'onglet Admin du frontend affiche ces chiffres : KPIs en cartes, et les graphiques sont des barres horizontales faites en CSS avec des div, aucune librairie de graphique.

### Vérifications finales

GET /api/stats/ca-mensuel?annee=2025 renvoie 3063 commandes livrées et 1723306.89 DT de CA sur les 12 mois, ce qui est identique à la requête A2 de requetes.js.

### Note d'usage

Les requêtes U1 et U6 modifient les prix et le stock à chaque exécution. Pour une démo fraîche, il faut restaurer le backup mongodump (dossier backup/medina) avec mongorestore.
