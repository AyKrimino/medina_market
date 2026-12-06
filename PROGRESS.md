# Progress

## Done
- Part 1: data cleaning (partie1.js) ✅
- Part 2: queries (requetes.js) ✅
- Part 3: backend skeleton + indexes ✅
- Router stubs created ✅
- F1: catalogue endpoint (pagination + filters + sort) ✅
  - GET /api/produits working: page/limit, categorie, prix_min/max, tag, en_stock, tri
  - Verified: total=800 (all), total=48 (Mode 100-200 desc), total=141 (en_stock+tag)
  - Sécurisation durcie: validate_query_keys rejette clés inconnues (400), valeurs dict (parse crochets Starlette) et caractères $ [ ] { } (400)

## Next
- F2: full-text search
