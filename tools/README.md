# Fabrication des données

Ces scripts Python ont servi à transformer le poster de Leonida en tuiles de carte et en zonage
(`data/zones.grid.txt`, `data/zones.json`). Le site n'en a pas besoin pour tourner : ils ne servent
que si tu veux corriger une zone ou ajouter un lieu.

Dépendances : `pip install numpy scipy pillow scikit-image opencv-python-headless`.

Les chemins sont écrits en dur : les scripts lisent et écrivent dans `/tmp/work`
(fichiers intermédiaires) et `/tmp/site` (sortie à recopier à la racine du dépôt).
Lance-les depuis ce dossier, dans cet ordre :

| Étape | Script | Ce qu'il fait |
| --- | --- | --- |
| 1 | `convert_srgb.py poster.jpg /tmp/work/map_full_srgb.png` | Passe le poster CMJN en sRGB avec son profil ICC (sinon tout vire au turquoise). |
| 2 | `build_master.py` | Recadre dans le cadre, efface la légende, le sceau et le texte du bas, redessine le quadrillage : `master.png`, 5379 × 7503 px. |
| 3 | `materials.py` | Classe chaque pixel par couleur (eau, vert, olive, sable, urbain, bâti) et bouche les trous laissés par les textes. |
| 4 | `build_zones.py` | Déduit les milieux (mer, lagon, lac, plage, ville, résidentiel, industrie, forêt, campagne, marais), puis les drapeaux île, bord de mer, route, isolé, relief, par cases de 6 px. |
| 5 | `build_regions.py` | Découpe comtés, villes, quartiers, îles, baies, lacs et lieux précis à partir de `gazetteer.py` et `regions.py`. |
| 6 | `export.py` | Écrit `zones.grid.txt` (5 couches de 897 × 1251 octets, compressées puis en base64) et `zones.json` (les lieux). |
| 7 | `tiles.py` | Découpe `master.png` en tuiles WebP de 512 px, niveaux 0 à 4. |

`gazetteer.py` liste chaque lieu avec la position de son étiquette sur le poster,
`regions.py` les frontières tracées à la main (comtés, parcs, marais, enceintes des lieux précis).
C'est là qu'il faut toucher pour corriger un lieu, puis relancer les étapes 5 et 6.

## Format de `zones.grid.txt`

Un flux zlib encodé en base64 (du texte, pour passer chez tous les hébergeurs). Une fois décodé et décompressé : en-tête de 9 octets (`VIMZ`, largeur et hauteur de la grille
en uint16 little-endian, nombre de couches en uint8), puis 5 couches d'un octet par case, ligne par ligne :

1. milieu : 1 haute mer, 2 lagons et côtes, 3 lacs et rivières, 4 plage, 5 centre-ville,
   6 résidentiel, 7 industrie et aéroports, 8 forêt, 9 campagne, 10 marais ;
2. comté, 3. lieu, 4. lieu précis : l'`id` d'une entrée de `zones.json` (0 = aucun) ;
5. drapeaux : 1 île, 2 bord de mer, 4 près d'une route, 8 loin de tout, 16 en hauteur.

Une case fait 6 px du poster. La légende du poster dit 1 mile = 600 px, donc une case ≈ 16 m de côté.
