// partie1.js
// partie 1.3 : on cherche les anomalies et on les corrige
// run avec : mongosh medina partie1.js

// ---------- A1 : prix en string ----------
print("A1 - prix stockés en string");

var nb = db.produits.countDocuments({ prix: { $type: "string" } });
print("il y a " + nb + " produits avec un prix en string");

// les prix en string utilisent une virgule (ex "103,0"), on la remplace par un point
db.produits.updateMany(
  { prix: { $type: "string" } },
  [
    { $set: { prix: { $replaceOne: { input: "$prix", find: ",", replacement: "." } } } },
    { $set: { prix: { $toDouble: "$prix" } } }
  ]
);

var nb2 = db.produits.countDocuments({ prix: { $type: "string" } });
print("apres correction il reste " + nb2);

// ---------- A2 : stock negatif ----------
print("A2 - stock negatif");

var nb = db.produits.countDocuments({ stock: { $lt: 0 } });
print("il y a " + nb + " produits avec un stock negatif");

// on met le stock a 0
db.produits.updateMany(
  { stock: { $lt: 0 } },
  { $set: { stock: 0 } }
);

var nb2 = db.produits.countDocuments({ stock: { $lt: 0 } });
print("apres correction il reste " + nb2);

// ---------- A3 : doublons clients ----------
print("A3 - doublons sur email client");

// on cherche les emails qui apparaissent plusieurs fois
var doublons = db.clients.aggregate([
  { $group: { _id: "$email", n: { $sum: 1 }, ids: { $push: "$_id" } } },
  { $match: { n: { $gt: 1 } } }
]).toArray();

print("nombre de groupes en doublon : " + doublons.length);

var supprimes = 0;
for (var i = 0; i < doublons.length; i++) {
  var d = doublons[i];
  d.ids.sort();
  var garde = d.ids[0];
  var aSuppr = d.ids.slice(1);

  // au cas ou des commandes ou avis pointent vers le doublon
  db.commandes.updateMany({ client_id: { $in: aSuppr } }, { $set: { client_id: garde } });
  db.avis.updateMany({ client_id: { $in: aSuppr } }, { $set: { client_id: garde } });

  var r = db.clients.deleteMany({ _id: { $in: aSuppr } });
  supprimes = supprimes + r.deletedCount;
  print("garde " + garde + ", supprime " + aSuppr);
}
print("clients supprimes : " + supprimes);

// ---------- A4 : montant_total faux ----------
print("A4 - montant_total incoherent");

// on cherche les commandes ou montant_total != sous_total + frais
var filtre = {
  $expr: {
    $gt: [
      { $abs: { $subtract: ["$montant_total", { $add: ["$sous_total", "$frais_livraison"] }] } },
      0.01
    ]
  }
};

var nb = db.commandes.countDocuments(filtre);
print("il y a " + nb + " commandes avec un mauvais montant_total");

// on recalcule montant_total a partir de sous_total et frais_livraison
db.commandes.updateMany(
  filtre,
  [{ $set: { montant_total: { $add: ["$sous_total", "$frais_livraison"] } } }]
);

var nb2 = db.commandes.countDocuments(filtre);
print("apres correction il reste " + nb2);

// ---------- A5 : livree sans date de livraison ----------
print("A5 - commande livree mais pas de date_livraison");

var nb = db.commandes.countDocuments({
  statut: "livree",
  "livraison.date_livraison": { $exists: false }
});
print("il y a " + nb + " commandes dans ce cas");

// on va chercher la date dans l'historique des statuts
var docs = db.commandes.find({
  statut: "livree",
  "livraison.date_livraison": { $exists: false }
}).toArray();

var corriges = 0;
for (var i = 0; i < docs.length; i++) {
  var cmd = docs[i];
  var dateLiv = null;

  for (var j = 0; j < cmd.historique_statuts.length; j++) {
    if (cmd.historique_statuts[j].statut == "livree") {
      dateLiv = cmd.historique_statuts[j].date;
    }
  }

  if (dateLiv != null) {
    db.commandes.updateOne(
      { _id: cmd._id },
      { $set: { "livraison.date_livraison": dateLiv } }
    );
  } else {
    // pas de date, on remet le statut a expediee
    db.commandes.updateOne(
      { _id: cmd._id },
      { $set: { statut: "expediee" } }
    );
  }
  corriges = corriges + 1;
}

print("commandes corrigees : " + corriges);

var nb2 = db.commandes.countDocuments({
  statut: "livree",
  "livraison.date_livraison": { $exists: false }
});
print("apres correction il reste " + nb2);

print("fini !");
