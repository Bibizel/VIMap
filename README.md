# VI Map — le tireur de spots de Leonida

Un site qui tire un point au hasard sur la carte de Leonida (GTA 6), en respectant ce que tu demandes :
une plage à Vice City, une forêt loin de toute route, un lagon autour des Keys, l'enceinte d'une prison…
Chaque spot arrive sur une carte postale « Bons baisers de… » avec le lieu, le comté, un repère,
la case du quadrillage du poster et la distance à Downtown.

![Aperçu de VI Map](docs/apercu.webp)

## Ce que sait faire le sélecteur

- **Milieu** : sur terre, dans l'eau ou peu importe, puis centre-ville, quartiers résidentiels,
  industrie et aéroports, plage, campagne, forêt, marais et mangroves, lacs et rivières, lagons et côtes, haute mer.
  Avec plusieurs milieux cochés, chacun a la même chance de sortir (désactivable : le tirage suit alors la surface).
- **Où** : les six régions (Vice City, Leonida Keys, Grassrivers, Port Gellhorn, Ambrosia, Mount Kalaga),
  les six comtés, et une recherche parmi près de 150 lieux : quartiers et îles de Vice City, villes, îles et keys,
  parcs et marais, lacs et rivières, baies et détroits, lieux précis. Les lieux choisis se cumulent.
- **Lieux précis** : aéroports, circuits, golfs, prisons, industrie, fermes et ranchs, loisirs.
- **Conditions** : sur une île, bord de mer (moins de 400 m), accessible en voiture (moins de 40 m d'une route),
  loin de tout (plus de 150 m de toute route), en hauteur.
- Chaque filtre affiche la surface qu'il laisse disponible, grise ce qui ne mène nulle part,
  et au survol la carte montre ce que donnerait le clic. Ce qui n'est pas tirable est voilé sur la carte.
- Lien partageable par spot (`#spot-X-Y`), carnet de route des 40 derniers tirages,
  lecture du terrain sous la souris, version téléphone avec tiroir.

## Comment les zones ont été faites

Le poster a été découpé en une grille de 897 × 1251 cases d'environ 16 m de côté (la légende du poster
donne 1 mile = 600 px). Chaque case a reçu un milieu d'après les couleurs du poster, puis un comté,
un lieu et d'éventuels drapeaux (île, côte, route, isolement, relief). Les comtés, parcs, marais
et enceintes des lieux précis ont été tracés à la main à partir du poster. Le tirage choisit une case
parmi celles qui passent tous les filtres, puis un point dans la case : le spot tombe donc
toujours dans la bonne zone.

Ce que ça implique : c'est le poster qui fait foi, pas le jeu. Au bord d'une route ou sous un ancien
texte du poster, une case peut se tromper de milieu, et l'échelle est celle de la légende du poster.
Le détail du format et les scripts de fabrication sont dans [`tools/`](tools/README.md).

## Lancer le site

Aucune compilation. Il faut juste un serveur web, parce que les modules JavaScript ne se chargent pas
depuis un fichier ouvert en double-clic :

```sh
python3 -m http.server 8000
# puis http://localhost:8000
```

Pour le mettre en ligne, n'importe quel hébergement statique fait l'affaire (GitHub Pages,
Netlify, Cloudflare Pages…) : on publie le dossier tel quel. GitHub Pages sur un dépôt privé
demande un abonnement payant ; sinon, rendre le dépôt public ou passer par un autre hébergeur.

## Fichiers

| Chemin | Contenu |
| --- | --- |
| `index.html`, `css/style.css` | La page et son habillage |
| `js/zones.js` | Lecture du zonage, filtres, tirage, description d'un point |
| `js/map.js` | Carte Leaflet, voile, épingle, règles du quadrillage, morceau de carte pour la carte postale |
| `js/postcard.js` | La carte postale |
| `js/app.js` | Le panneau de filtres, la recherche, le carnet, le partage |
| `js/catalog.js` | Tous les libellés, pictos, petites phrases et timbres |
| `data/` | `zones.grid.txt` (le zonage compressé, 160 Ko) et `zones.json` (les lieux) |
| `tiles/` | La carte en tuiles WebP de 512 px, 5 niveaux de zoom |
| `tools/` | Les scripts Python qui ont produit `data/` et `tiles/` |

## Crédits

- Fond de carte : poster fan-made « Visit Leonida », retravaillé (couleurs, légende et sceau effacés).
  Son auteur n'est pas indiqué sur le fichier : s'il est connu, il mérite d'être crédité ici.
- [Leaflet](https://leafletjs.com) 1.9.4, licence BSD-2-Clause (`vendor/leaflet/LICENSE`).
- Polices sous licence SIL Open Font License (`fonts/LICENSE-*.txt`) : Bungee et Bungee Shade
  (David Jonathan Ross), Overpass et Overpass Mono (Delve Withrington, Red Hat), Shrikhand (Jonny Pinhorn),
  Gochi Hand (HT Fonts).

VI Map est un projet de fan, sans lien avec Rockstar Games ni Take-Two Interactive.
Grand Theft Auto et GTA sont des marques de Take-Two Interactive.
