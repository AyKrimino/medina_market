// requetes.js
// partie 2 : les requetes demandees
// run avec : mongosh medina requetes.js

// ======================================================
// NIVEAU 1 - RECHERCHE
// ======================================================

// R1 : les 10 produits d'artisanat actifs les plus chers
print("R1 - top 10 artisanat actifs les plus chers");
var r1 = db.produits.find(
  { categorie: "Artisanat", actif: true },
  { nom: 1, sous_categorie: 1, prix: 1, _id: 0 }
).sort({ prix: -1 }).limit(10).toArray();
r1.forEach(function(p) {
  print("  " + p.nom + " | " + p.sous_categorie + " | " + p.prix + " DT");
});

// R2 : nombre de clients qui ont au moins une adresse a Sfax
print("R2 - nombre de clients avec une adresse a Sfax");
var r2 = db.clients.countDocuments({ "adresses.ville": "Sfax" });
print("  resultat : " + r2);

// R3 : produits en stock, entre 50 et 150 DT, tag fait main, du moins cher au plus cher
print("R3 - produits en stock 50-150 DT avec tag fait main");
var r3 = db.produits.find(
  {
    stock: { $gt: 0 },
    prix: { $gte: 50, $lte: 150 },
    tags: "fait main"
  },
  { nom: 1, prix: 1, stock: 1, _id: 0 }
).sort({ prix: 1 }).toArray();
r3.forEach(function(p) {
  print("  " + p.nom + " | " + p.prix + " DT | stock " + p.stock);
});

// R4 : nombre de commandes livrees en decembre 2025
print("R4 - commandes livrees en decembre 2025");
var r4 = db.commandes.countDocuments({
  statut: "livree",
  date_commande: {
    $gte: ISODate("2025-12-01T00:00:00Z"),
    $lt: ISODate("2026-01-01T00:00:00Z")
  }
});
print("  resultat : " + r4);

// R5 : articles de mode dispo en taille XL avec au moins 5 pieces, en affichant juste la variante
print("R5 - mode taille XL avec stock >= 5");
var r5 = db.produits.find(
  {
    categorie: "Mode",
    variantes: { $elemMatch: { taille: "XL", stock: { $gte: 5 } } }
  },
  { nom: 1, "variantes": { $elemMatch: { taille: "XL", stock: { $gte: 5 } } }, _id: 0 }
).toArray();
r5.forEach(function(p) {
  print("  " + p.nom + " -> " + JSON.stringify(p.variantes));
});

// R6 : nombre de produits qui ont a la fois les tags fait main et cadeau
print("R6 - produits avec tags fait main ET cadeau");
var r6 = db.produits.countDocuments({ tags: { $all: ["fait main", "cadeau"] } });
print("  resultat : " + r6);

// R7 : nombre de clients sans telephone
print("R7 - clients sans telephone");
var r7 = db.clients.countDocuments({ telephone: { $exists: false } });
print("  resultat : " + r7);

// R8 : produits dont le nom contient kilim (sans tenir compte de la casse)
print("R8 - produits avec kilim dans le nom");
var r8 = db.produits.find(
  { nom: { $regex: "kilim", $options: "i" } },
  { nom: 1, _id: 0 }
).toArray();
r8.forEach(function(p) {
  print("  " + p.nom);
});

// R9 : nombre de commandes avec au moins 4 lignes
print("R9 - commandes avec au moins 4 lignes");
var r9 = db.commandes.countDocuments({ "lignes.3": { $exists: true } });
print("  resultat : " + r9);

// R10 : 5 clients or abonnes newsletter avec le plus de points
print("R10 - top 5 clients or abonnes newsletter");
var r10 = db.clients.find(
  { "fidelite.niveau": "or", "preferences.newsletter": true },
  { prenom: 1, nom: 1, "fidelite.points": 1, _id: 0 }
).sort({ "fidelite.points": -1 }).limit(5).toArray();
r10.forEach(function(c) {
  print("  " + c.prenom + " " + c.nom + " | " + c.fidelite.points + " points");
});

// ======================================================
// NIVEAU 2 - MISES A JOUR
// ======================================================

// U1 : augmenter de 5% le prix des produits Samsung
print("U1 - prix Samsung +5%");

// on cherche la marque dans caracteristiques.marque (surtout pour Electronique)
var avant = db.produits.countDocuments({ "caracteristiques.marque": "Samsung" });
print("  produits Samsung avant : " + avant);

db.produits.updateMany(
  { "caracteristiques.marque": "Samsung" },
  [{ $set: { prix: { $round: [{ $multiply: ["$prix", 1.05] }, 2] } } }]
);

// on affiche un exemple avant/apres
var ex = db.produits.findOne({ "caracteristiques.marque": "Samsung" }, { nom: 1, prix: 1, _id: 0 });
print("  exemple apres : " + ex.nom + " -> " + ex.prix + " DT");

// U2 : ajouter le tag promo-ete aux produits remises d'au moins 30%, sans doublon
print("U2 - tag promo-ete pour remise >= 30%");

var avantU2 = db.produits.countDocuments({
  "promotion.pourcentage": { $gte: 30 },
  tags: { $ne: "promo-ete" }
});
print("  produits a tagger : " + avantU2);

// on ajoute le tag seulement s'il n'est pas deja la
db.produits.updateMany(
  { "promotion.pourcentage": { $gte: 30 } },
  { $addToSet: { tags: "promo-ete" } }
);

var apresU2 = db.produits.countDocuments({ tags: "promo-ete" });
print("  total produits avec tag promo-ete apres : " + apresU2);

// U3 : annuler les commandes en attente depuis plus de 30 jours (ref 30/06/2026)
print("U3 - annuler commandes en_attente > 30 jours");

var dateRef = new Date("2026-06-30T00:00:00Z");
var limite = new Date(dateRef.getTime() - 30 * 24 * 60 * 60 * 1000);
print("  date limite : " + limite.toISOString());

var aAnnuler = db.commandes.countDocuments({
  statut: "en_attente",
  date_commande: { $lt: limite }
});
print("  commandes a annuler : " + aAnnuler);

// on ajoute l'evenement annulee dans l'historique et on change le statut
db.commandes.updateMany(
  { statut: "en_attente", date_commande: { $lt: limite } },
  {
    $set: { statut: "annulee" },
    $push: { historique_statuts: { statut: "annulee", date: dateRef } }
  }
);

var reste = db.commandes.countDocuments({ statut: "en_attente", date_commande: { $lt: limite } });
print("  commandes encore a annuler : " + reste);

// U4 : creer le vendeur V061 s'il n'existe pas, sinon le mettre a jour
print("U4 - upsert vendeur V061");

var resU4 = db.vendeurs.updateOne(
  { _id: "V061" },
  {
    $set: {
      nom_boutique: "Nouvelle Boutique Medina",
      categories: ["Artisanat"],
      adresse: {
        rue: "1 rue de la Medina",
        ville: "Tunis",
        gouvernorat: "Tunis",
        code_postal: "1000",
        localisation: { type: "Point", coordinates: [10.1817, 36.8074] }
      },
      contact: { email: "contact@nouvelle-medina.tn", telephone: "+216 70 000 000" },
      certifie: false,
      taux_commission: 0.1
    },
    $setOnInsert: { date_inscription: new Date() }
  },
  { upsert: true }
);

print("  matched : " + resU4.matchedCount + " | inserted : " + resU4.upsertedCount);
var v061 = db.vendeurs.findOne({ _id: "V061" }, { nom_boutique: 1, _id: 1 });
print("  V061 : " + v061.nom_boutique);

// U5 : retirer les promotions expirees au 30/06/2026
print("U5 - retirer promotions expirees au 30/06/2026");

var dateFin = new Date("2026-06-30T00:00:00Z");
var aSuppr = db.produits.countDocuments({ "promotion.date_fin": { $lt: dateFin } });
print("  produits avec promo expiree : " + aSuppr);

db.produits.updateMany(
  { "promotion.date_fin": { $lt: dateFin } },
  { $unset: { promotion: "" } }
);

var restePromo = db.produits.countDocuments({ "promotion.date_fin": { $lt: dateFin } });
print("  restant apres : " + restePromo);

// U6 : retirer 1 piece du stock variante M et du stock total (en une seule requete)
print("U6 - retirer 1 piece stock variante M");

// on prend un article de mode avec une variante M et stock > 0
var article = db.produits.findOne({
  categorie: "Mode",
  variantes: { $elemMatch: { taille: "M", stock: { $gte: 1 } } },
  stock: { $gte: 1 }
}, { nom: 1, stock: 1, "variantes": { $elemMatch: { taille: "M" } } });

print("  article : " + article.nom + " | stock total avant : " + article.stock + " | variante M avant : " + article.variantes[0].stock);

// on decremente en une seule requete avec arrayFilters
db.produits.updateOne(
  { _id: article._id, "variantes.taille": "M" },
  {
    $inc: { stock: -1, "variantes.$[v].stock": -1 }
  },
  { arrayFilters: [{ "v.taille": "M" }] }
);

var apresU6 = db.produits.findOne({ _id: article._id }, { stock: 1, "variantes": { $elemMatch: { taille: "M" } } });
print("  stock total apres : " + apresU6.stock + " | variante M apres : " + apresU6.variantes[0].stock);

// ======================================================
// NIVEAU 3 - AGREGATIONS
// ======================================================

// A1 : nombre de produits et prix moyen par categorie
print("A1 - nombre de produits et prix moyen par categorie");
var a1 = db.produits.aggregate([
  { $group: { _id: "$categorie", nb: { $sum: 1 }, prix_moyen: { $avg: "$prix" } } },
  { $sort: { nb: -1 } }
]).toArray();
a1.forEach(function(c) {
  print("  " + c._id + " : " + c.nb + " produits, prix moyen " + Math.round(c.prix_moyen * 100) / 100 + " DT");
});

// A2 : chiffre d'affaires mensuel de 2025 (commandes livrees)
print("A2 - chiffre d'affaires mensuel 2025 (livrees)");
var a2 = db.commandes.aggregate([
  {
    $match: {
      statut: "livree",
      date_commande: { $gte: ISODate("2025-01-01"), $lt: ISODate("2026-01-01") }
    }
  },
  {
    $group: {
      _id: { mois: { $month: "$date_commande" } },
      ca: { $sum: "$montant_total" },
      nb: { $sum: 1 }
    }
  },
  { $sort: { "_id.mois": 1 } }
]).toArray();
a2.forEach(function(m) {
  print("  mois " + m._id.mois + " : " + Math.round(m.ca * 100) / 100 + " DT (" + m.nb + " commandes)");
});

// A3 : top 10 des produits les plus vendus en quantite
print("A3 - top 10 produits les plus vendus");
var a3 = db.commandes.aggregate([
  { $unwind: "$lignes" },
  {
    $group: {
      _id: "$lignes.produit_id",
      nom: { $first: "$lignes.nom" },
      qte: { $sum: "$lignes.quantite" }
    }
  },
  { $sort: { qte: -1 } },
  { $limit: 10 }
]).toArray();
a3.forEach(function(p) {
  print("  " + p.nom + " : " + p.qte + " vendus");
});

// A4 : CA et commission pour les 5 meilleurs vendeurs, avec nom de boutique
print("A4 - top 5 vendeurs par CA + commission");
var a4 = db.commandes.aggregate([
  { $unwind: "$lignes" },
  {
    $group: {
      _id: "$lignes.vendeur_id",
      ca: { $sum: { $multiply: ["$lignes.quantite", "$lignes.prix_unitaire"] } }
    }
  },
  { $sort: { ca: -1 } },
  { $limit: 5 },
  {
    $lookup: {
      from: "vendeurs",
      localField: "_id",
      foreignField: "_id",
      as: "v"
    }
  },
  { $unwind: "$v" },
  {
    $project: {
      _id: 0,
      vendeur: "$_id",
      boutique: "$v.nom_boutique",
      ca: { $round: ["$ca", 2] },
      commission: { $round: [{ $multiply: ["$ca", "$v.taux_commission"] }, 2] }
    }
  }
]).toArray();
a4.forEach(function(v) {
  print("  " + v.vendeur + " (" + v.boutique + ") : CA " + v.ca + " DT, commission " + v.commission + " DT");
});

// A5 : panier moyen par niveau de fidelite des clients
print("A5 - panier moyen par niveau de fidelite");
var a5 = db.commandes.aggregate([
  { $match: { statut: "livree" } },
  {
    $lookup: {
      from: "clients",
      localField: "client_id",
      foreignField: "_id",
      as: "c"
    }
  },
  { $unwind: "$c" },
  {
    $group: {
      _id: "$c.fidelite.niveau",
      panier: { $avg: "$montant_total" },
      nb: { $sum: 1 }
    }
  },
  { $sort: { panier: -1 } }
]).toArray();
a5.forEach(function(n) {
  print("  " + n._id + " : panier moyen " + Math.round(n.panier * 100) / 100 + " DT (" + n.nb + " commandes)");
});

// A6 : note moyenne et nombre d'avis par categorie de produit
print("A6 - note moyenne et nb d'avis par categorie");
var a6 = db.avis.aggregate([
  {
    $lookup: {
      from: "produits",
      localField: "produit_id",
      foreignField: "_id",
      as: "p"
    }
  },
  { $unwind: "$p" },
  {
    $group: {
      _id: "$p.categorie",
      note_moy: { $avg: "$note" },
      nb: { $sum: 1 }
    }
  },
  { $sort: { note_moy: -1 } }
]).toArray();
a6.forEach(function(c) {
  print("  " + c._id + " : note moyenne " + Math.round(c.note_moy * 100) / 100 + " (" + c.nb + " avis)");
});

// A7 : delai moyen de livraison en jours par transporteur
print("A7 - delai moyen de livraison par transporteur");
var a7 = db.commandes.aggregate([
  {
    $match: {
      statut: "livree",
      "livraison.date_livraison": { $exists: true }
    }
  },
  {
    $group: {
      _id: "$livraison.transporteur",
      delai: {
        $avg: {
          $divide: [
            { $subtract: ["$livraison.date_livraison", "$date_commande"] },
            1000 * 60 * 60 * 24
          ]
        }
      },
      nb: { $sum: 1 }
    }
  },
  { $sort: { delai: 1 } }
]).toArray();
a7.forEach(function(t) {
  print("  " + t._id + " : " + Math.round(t.delai * 100) / 100 + " jours (" + t.nb + " commandes)");
});

// A8 : repartition des produits par tranche de prix
print("A8 - repartition des produits par tranche de prix");
var a8 = db.produits.aggregate([
  {
    $bucket: {
      groupBy: "$prix",
      boundaries: [0, 50, 100, 250, 500, 1000, 99999999],
      default: "autre",
      output: { nb: { $sum: 1 } }
    }
  }
]).toArray();
a8.forEach(function(b) {
  print("  [" + b._id + " +] : " + b.nb + " produits");
});

// A9 : pour les produits cadeau actifs : total + repartition par categorie + tranche de prix
print("A9 - produits cadeau actifs : total + repartition cat et prix");
var a9 = db.produits.aggregate([
  { $match: { actif: true, tags: "cadeau" } },
  {
    $facet: {
      total: [{ $count: "n" }],
      par_categorie: [
        { $group: { _id: "$categorie", nb: { $sum: 1 } } },
        { $sort: { nb: -1 } }
      ],
      par_tranche: [
        {
          $bucket: {
            groupBy: "$prix",
            boundaries: [0, 50, 100, 250, 500, 1000, 99999999],
            default: "autre",
            output: { nb: { $sum: 1 } }
          }
        }
      ]
    }
  }
]).toArray()[0];
print("  total : " + (a9.total[0] ? a9.total[0].n : 0));
print("  par categorie :");
a9.par_categorie.forEach(function(c) { print("    " + c._id + " : " + c.nb); });
print("  par tranche de prix :");
a9.par_tranche.forEach(function(b) { print("    [" + b._id + " +] : " + b.nb); });

// A10 : nombre de clients qui n'ont jamais commande
print("A10 - clients qui n'ont jamais commande");
var idsAvecCommande = db.commandes.distinct("client_id");
var a10 = db.clients.countDocuments({ _id: { $nin: idsAvecCommande } });
print("  resultat : " + a10);

// A11 : taux d'annulation par mode de paiement
print("A11 - taux d'annulation par mode de paiement");
var a11 = db.commandes.aggregate([
  {
    $group: {
      _id: "$paiement.mode",
      total: { $sum: 1 },
      annulees: { $sum: { $cond: [{ $eq: ["$statut", "annulee"] }, 1, 0] } }
    }
  },
  {
    $project: {
      mode: "$_id",
      total: 1,
      annulees: 1,
      taux: { $round: [{ $multiply: [{ $divide: ["$annulees", "$total"] }, 100] }, 2] }
    }
  },
  { $sort: { taux: -1 } }
]).toArray();
a11.forEach(function(m) {
  print("  " + m.mode + " : " + m.taux + "% (" + m.annulees + "/" + m.total + ")");
});

// A12 : verifier que evaluation.moyenne / nb_avis correspond aux avis reels
print("A12 - verif note moyenne stockee vs avis reels");
var a12 = db.produits.aggregate([
  {
    $lookup: {
      from: "avis",
      localField: "_id",
      foreignField: "produit_id",
      as: "v"
    }
  },
  {
    $project: {
      nom: 1,
      moy_stockee: "$evaluation.moyenne",
      nb_stocke: "$evaluation.nb_avis",
      moy_reelle: { $round: [{ $avg: "$v.note" }, 2] },
      nb_reel: { $size: "$v" }
    }
  },
  {
    $match: {
      $expr: {
        $or: [
          { $ne: ["$nb_stocke", "$nb_reel"] },
          { $gt: [{ $abs: { $subtract: ["$moy_stockee", "$moy_reelle"] } }, 0.01] }
        ]
      }
    }
  },
  { $count: "n" }
]).toArray();
print("  produits avec ecart : " + (a12[0] ? a12[0].n : 0));

// A13 : les 3 mois de l'annee les plus actifs, toutes annees confondues
print("A13 - les 3 mois les plus actifs (toutes annees)");
var a13 = db.commandes.aggregate([
  {
    $group: {
      _id: { $month: "$date_commande" },
      nb: { $sum: 1 }
    }
  },
  { $sort: { nb: -1 } },
  { $limit: 3 }
]).toArray();
a13.forEach(function(m) {
  print("  mois " + m._id + " : " + m.nb + " commandes");
});
