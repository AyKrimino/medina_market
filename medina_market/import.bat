@echo off
REM Import du jeu de données Médina Market dans MongoDB (Windows)
REM Usage : import.bat   ou   import.bat "mongodb+srv://utilisateur:motdepasse@cluster.xxxxx.mongodb.net"
REM Prérequis : MongoDB Database Tools (mongoimport) dans le PATH.
set URI=%~1
if "%URI%"=="" set URI=mongodb://localhost:27017
for %%c in (vendeurs produits clients commandes avis) do (
  echo ^>^> %%c
  mongoimport --uri "%URI%" --db medina --collection %%c --file "%~dp0data\%%c.json" --jsonArray --drop
)
echo Import termine : base medina.
