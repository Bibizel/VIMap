# Fabrication des données

Ces scripts transforment le poster de Leonida en tuiles et en zonage. Le site n'en a pas besoin pour tourner :
ils ne servent que pour corriger une zone ou ajouter un lieu.

Dépendances : `pip install numpy scipy pillow scikit-image opencv-python-headless`.

Les fichiers intermédiaires vont dans `/tmp/work` (ou dans `$VIMAP_TRAVAIL`). Les étapes 3 à 8 écrivent
directement dans `data/` et `img/`. À lancer depuis ce dossier, dans cet ordre :

| Étape | Script | Ce qu'il fait |
| --- | --- | --- |
| 1 | `convert_srgb.py poster.jpg /tmp/work/map_full_srgb.png` | Passe le poster CMJN en sRGB avec son profil ICC (sinon tout vire au turquoise). |
| 2 | `build_master.py` | Recadre, efface la légende, le sceau et le texte du bas, redessine le quadrillage : `master.png`, 5379 × 7503 px. |
| 3 | `sol.py` | Sépare les teintes du poster (eau, urbain, sable, trois verts), relève les routes, met de côté les étiquettes. |
| 4 | `milieux.py` | Donne un milieu à chaque case et absorbe les confettis. |
| 5 | `lieux.py` | Trace comtés, parcs, villes, quartiers, îles, baies et lieux précis en suivant les routes et les rivières. |
| 6 | `export.py` | Écrit `zones.grid.txt`, `cote.txt` et `zones.json`, avec les drapeaux île, mer, route, loin. |
| 7 | `noms.py` | Relève le contour des noms et des écussons de route : `noms.txt`. `--voir` en fait une image de contrôle. |
| 8 | `echantillons.py` | Découpe un vrai morceau de carte par milieu pour la légende : `img/milieux.webp`. |
| 9 | `tiles.py /tmp/work/master.png ../tiles` | Découpe le poster en tuiles WebP de 512 px et fond ses bords dans le bleu de la page. |

Pour corriger une zone :

- `gazetteer.py` liste les lieux, avec la position de leur étiquette sur le poster ;
- `frontieres.py` contient ce qui se décide à l'œil : quelques points de passage par frontière. `trace.py` les relie
  en collant à une autoroute, à une route ou à un cours d'eau, puis lisse ;
- ensuite, relancer les étapes 5 et 6.

`commun.py` rassemble les chemins, la taille de la grille et les outils partagés.

## Format des données

Trois fichiers sont des flux zlib encodés en base64 : du texte, pour passer chez tous les hébergeurs.
Les entiers sont en little-endian.

**`zones.grid.txt`** : un en-tête de 9 octets (`VIMZ`, largeur et hauteur en uint16, nombre de couches en uint8),
puis 5 couches d'un octet par case, ligne par ligne :

1. milieu : 1 haute mer, 2 près du bord, 3 lac ou rivière, 4 plage, 5 centre-ville, 6 résidentiel, 7 industriel,
   8 forêt, 9 campagne, 10 marais, 11 montagne ;
2. comté, 3. lieu, 4. lieu précis : l'`id` d'une entrée de `zones.json` (0 = aucun) ;
5. drapeaux : 1 île, 2 bord de mer, 4 près d'une route, 8 loin des routes.

**`cote.txt`** : le trait de côte. Le nombre de boucles (uint32), puis pour chacune son nombre de points (uint16),
son premier point (2 × int32) et les écarts d'un point au suivant (2 × int16). Les coordonnées sont en demi-pixels
du poster. Une boucle dans une autre est un lac.

**`noms.txt`** : le nombre de noms (uint16), le nombre de boucles de chacun (uint16), puis les boucles, au même format.

Une case fait 6 px du poster. La légende du poster dit 1 mile = 600 px, donc une case fait environ 16 m de côté.
