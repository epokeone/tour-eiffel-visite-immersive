# Tour Eiffel — Visite immersive

Application web de visite d'une maquette de la tour Eiffel réalisée dans Autodesk Fusion à l'échelle 1:1000. Le navigateur affiche le modèle en couleur avec Three.js, des vues guidées et six ascenseurs animés.

Ce dépôt contient le **code de l'application et les outils de conversion**. Les modèles Fusion, l'export OBJ et les maillages GLB volumineux sont distribués séparément et exclus de Git.

## Fonctionnalités

- Vue générale et vues rapprochées du premier étage, du deuxième étage et du sommet.
- Rotation, zoom et plein écran.
- Quatre ascenseurs inclinés à cabines doubles et deux ascenseurs verticaux.
- Commandes individuelles, curseur de position pour chaque ascenseur et lancement commun.
- Suivi de cabine conservant ses couleurs d'origine.
- Chargement progressif de la vue générale et remplacement par une zone détaillée à la demande.
- Couleurs issues de l'export Fusion et transparence approchée des vitrages.

## Démarrer en local

Prérequis : Node.js 22 ou ultérieur, un navigateur prenant en charge WebGL et une connexion Internet pour charger Three.js 0.170.0 depuis jsDelivr.

```sh
npm start
```

Ouvrir ensuite [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Sous Windows, `Demarrer-demo.cmd` permet également de lancer le serveur et d'ouvrir le navigateur. Aucun paquet npm n'est nécessaire pour démarrer le site ou exécuter les tests.

**Après un clonage, les fichiers 3D doivent être ajoutés avant de voir la tour.** Sans eux, l'interface peut s'afficher mais le modèle ne peut pas se charger. Ne pas ouvrir directement `index.html` avec une URL `file://` : les modules et les chargements de ressources nécessitent un serveur HTTP.

## Installer les fichiers 3D

Les fichiers GLB sont disponibles dans la [Release v1.0.0](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/tag/v1.0.0).

1. Télécharger les **trois archives ZIP** ci-dessous. Elles sont toutes nécessaires pour obtenir le modèle complet.
2. Extraire leur contenu dans **le même dossier racine du projet**, celui qui contient `index.html`. Les chemins `assets/tour-complete-couleur-haute-20261213-frises/` sont déjà inclus dans les ZIP : ne pas ajouter un dossier `assets` supplémentaire ni conserver un sous-dossier portant le nom du ZIP.
3. Vérifier la présence de `manifest.json` à l'emplacement indiqué ci-dessous, puis lancer `npm start`.

| Archive à télécharger | Contenu | Taille approximative |
| --- | --- | --- |
| [ZIP 01 — Vue générale et ascenseurs](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/download/v1.0.0/tour-eiffel-glb-01-vue-generale-et-ascenseurs.zip) | Vue générale, six cabines, manifeste et rapport de validation | 135 Mo |
| [ZIP 02 — Détails de la partie basse](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/download/v1.0.0/tour-eiffel-glb-02-details-partie-basse.zip) | Détails de la structure du bas au premier étage | 578 Mo |
| [ZIP 03 — Détails des étages et du sommet](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/download/v1.0.0/tour-eiffel-glb-03-details-etages-et-sommet.zip) | Autres zones détaillées | 519 Mo |

Ce sont des ZIP indépendants, à extraire tous au même endroit. La Release fournit aussi une [notice d'installation](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/download/v1.0.0/INSTALLATION.txt) et les [empreintes SHA-256](https://github.com/epokeone/tour-eiffel-visite-immersive/releases/download/v1.0.0/SHA256SUMS.txt).

Après extraction, l'arborescence attendue est :

```text
assets/
└── tour-complete-couleur-haute-20261213-frises/
    ├── manifest.json
    ├── overview-*.glb
    ├── detail-*.glb
    ├── lift-east.glb
    ├── lift-north.glb
    ├── lift-west.glb
    ├── lift-south.glb
    ├── lift-summit-left.glb
    └── lift-summit-right.glb
```

Les noms exacts des blocs et leurs caractéristiques figurent dans `manifest.json`. Conserver l'ensemble du dossier : les GLB seuls ne suffisent pas. Si son nom change, adapter `assetRoot` dans `tower-model.js`.

Le téléchargement des trois ZIP représente environ **1,23 Go** et les ressources extraites occupent environ **3,9 Go**. Leur installation est manuelle ; les maillages restent exclus de l'historique Git. L'export OBJ haute qualité d'origine, d'environ **18 Go**, n'est pas nécessaire pour utiliser le site et n'est pas fourni dans ces archives.

## Organisation

```text
index.html                 Interface et import map de Three.js
styles.css                 Présentation et adaptation aux écrans
app.js                     Scène, vues, commandes et suivi des ascenseurs
tower-model.js             Chargement des blocs du modèle et des cabines
lift-scene.js              Liaison entre l'animation et les cabines 3D
lift-motion.js / .mjs       Trajectoires et cycle de déplacement
follow-camera.js / .mjs     Gestion du cadrage en suivi
serve-eiffel-demo.js        Serveur HTTP local, port 8000
tools/                     Conversion, validation et tests
config/                    Référence de l'export et exclusion des anciennes lettres
assets/                    Modèles à ajouter localement, ignorés par Git
```

Les variantes `.js` et `.mjs` des modules de mouvement et de suivi sont volontairement conservées pour les usages navigateur et Node.js. Lors d'une évolution, garder chaque paire synchronisée.

## Contrôles

Tester les six trajets, les stations, les positions initiales et la périodicité :

```sh
npm test
```

Valider un dossier GLB après l'avoir installé :

```sh
node tools/validate-color-high.mjs assets/tour-complete-couleur-haute-20261213-frises
```

Le validateur vérifie les fichiers GLB, les indices, les comptages de triangles et la présence des six cabines. La validation géométrique ne remplace pas un contrôle visuel dans le navigateur.

## Conversion depuis Fusion

Le convertisseur lit un OBJ triangulé et son fichier MTL, puis produit des blocs GLB pour la vue générale, les détails et les six ensembles mobiles. Les coordonnées passent de Z vertical dans Fusion à Y vertical dans le navigateur. La référence fournie utilise des coordonnées OBJ en centimètres pour une maquette 1:1000 ; une modification des unités impose une adaptation du cadrage et des trajectoires.

Installer uniquement la dépendance des outils :

```sh
npm --prefix tools ci
```

Exemple PowerShell, avec l'export source correspondant à la référence fournie :

```powershell
node --expose-gc --max-old-space-size=12288 tools/convert-color-current.mjs `
  "exports/tour-eiffel-haute-couleur.obj" `
  "exports/tour-eiffel-haute-couleur.mtl" `
  "config/export-reference" `
  "assets/tour-complete-couleur-haute-20261213-frises" `
  "config/exclusions-frises.json"
```

Le dernier argument est optionnel pour le convertisseur, mais nécessaire pour reproduire la correction des inscriptions de cette version. Il retire l'ancienne petite rangée Trocadéro en conservant les grandes lettres.

**La configuration est liée à l'export de Tour Eiffel 3 version 83.** Les indices de groupes, les noms et les limites des cabines doivent être réidentifiés et contrôlés pour un nouvel export dont la structure a changé. Ne pas réutiliser aveuglément les indices de cette référence ni ceux du filtre d'exclusion. Les anciens scripts d'édition Fusion et les historiques de conversation ne sont pas inclus dans ce dépôt.

La vue générale est simplifiée ; les blocs détaillés conservent les triangles de l'export retenus après exclusions. Les apparences diffusées par le MTL ne reproduisent pas tous les shaders et reflets du rendu Fusion. Les mouvements d'ascenseur sont une animation visuelle, pas une simulation mécanique ni une preuve d'absence de collision.

## Hébergement sur Synology

Le site est statique : aucun serveur Python, Java ou Node.js n'est requis sur le NAS pour l'affichage.

1. Copier les fichiers du site et le dossier `assets` complet dans le répertoire servi par Web Station.
2. Conserver les chemins relatifs et permettre l'accès HTTP aux fichiers `.js`, `.json` et `.glb`.
3. Vérifier la vue générale, les vues détaillées, les six curseurs et les commandes de lecture.

Les outils de conversion, `node_modules`, le dossier `.git` et les sources Fusion/OBJ ne sont pas nécessaires sur l'hébergement web. Lors d'une mise à jour des ressources, utiliser un nouveau dossier de modèle et actualiser les paramètres de cache des imports pour éviter de mélanger deux versions.

## Préparer la publication sur GitHub

Un dépôt Git local sur la branche `main` est déjà initialisé. Aucun commit ni envoi n'est réalisé automatiquement. Après vérification :

```sh
git status --short
git add .
git diff --cached --stat
git commit -m "Prépare la visite immersive de la tour Eiffel"
```

Créer ensuite un dépôt vide sur GitHub, puis y associer ce dossier :

```sh
git remote add origin https://github.com/VOTRE_COMPTE/tour-eiffel-visite-immersive.git
git push -u origin main
```

Le `.gitignore` exclut les modèles 3D, tout le contenu généré de `assets` sauf son fichier explicatif, les archives, les dépendances et les fichiers locaux. Il filtre par chemin et extension, **pas par taille**. Vérifier les fichiers ajoutés avant chaque commit et ne pas utiliser `git add -f` pour les gros modèles. Ajouter une règle d'ignorance n'enlève pas un fichier déjà suivi de l'historique Git.

## Dépendances et licence

- Three.js 0.170.0 : chargé depuis jsDelivr par le navigateur, licence MIT.
- meshoptimizer 1.3.0 : utilisé uniquement par le convertisseur, licence MIT ; version verrouillée dans `tools/package-lock.json`.

La licence du code original et les conditions de distribution des modèles 3D restent à définir par l'auteur. Aucune licence n'est choisie automatiquement pour le projet.
