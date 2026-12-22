# VI Map

On complète une phrase, l'eau monte sur tout ce qui ne colle pas, et un parachute te pose au hasard
dans ce qui reste au sec. Sur la carte de Leonida, l'État de GTA 6.

> Largue-moi **dans une forêt**, **à Vice City ou à Capri**, **loin des routes**.

![VI Map : la phrase à gauche, la carte inondée à droite, la toile de parachute entre les deux](docs/apercu.webp)

## Ce qu'on peut demander

- **Un milieu** : centre-ville, résidentiel, industriel, plage, campagne, forêt, montagne, marais, lac ou rivière,
  près du bord, haute mer. Ou toute la terre ferme, ou toute l'eau. Avec plusieurs milieux, chacun a la même chance
  de sortir (ça se décoche : le plus grand gagne alors presque toujours).
- **Un endroit** : les six régions, les comtés, et près de 150 noms relevés sur le poster (quartiers, villes, îles, parcs,
  lacs, baies, adresses précises), à chercher ou à déplier. Et des types d'endroits : une prison, un aéroport, un golf…
- **Une condition** : près d'une route (moins de 40 m), loin des routes (plus de 150 m), au bord de la mer, sur une île.

Chaque choix affiche la surface qu'il laisse. Au survol, la carte montre ce que donnerait le clic.
Le résultat arrive sur une carte postale : la vue d'avion devant, le mot et l'adresse derrière.
Chaque point a son lien (`#spot-X-Y`) et les 40 derniers largages restent dans « Points de chute ».

## La direction artistique

Une seule idée, le largage, et tout en découle.

- **Deux aplats.** Le rose est l'endroit où l'on parle, la mer est l'endroit où l'on tombe. Pas de cadres, d'ombres,
  de dégradés, de coins arrondis ni d'icônes : ce qui est choisi est un pavé d'encre.
- **Une toile de parachute**, posée sur la couture entre les deux. C'est le bouton, le logo, le repère sur la carte et le timbre.
- **Les filtres sont une phrase**, pas un panneau de réglages.
- **La légende est faite de vrais morceaux du poster**, pas de pictogrammes.
- **Une seule police**, Archivo : large pour le nom, condensée en capitales pour les lieux, comme sur les panneaux.
- **La carte postale** reprend les vues aériennes « En avion au-dessus de… » des années 50. La photo est calculée
  dans le navigateur : la carte mise en perspective, vue du sud, avec quelqu'un sous sa toile au bon endroit.

À part le fond de carte, rien ne vient de Rockstar : ni logo, ni typo, ni visuel, ni personnage.

## Les zones

Le poster fait foi, pas le jeu. Chaque limite suit quelque chose qui y est dessiné :

- les milieux viennent des teintes du poster (trois verts, le sable, l'urbain, l'eau) ;
- les comtés et les parcs suivent les autoroutes, les routes et les rivières ;
- les quartiers se partagent la ville à pied, donc les limites tombent sur les grands axes et les canaux ;
- le rivage est relevé au demi-pixel.

En dessous, il y a une grille de 897 × 1251 cases de 16 m, qui sert à compter et à tirer. À l'écran on n'en voit rien :
les contours sont lissés, recoupés par le vrai trait de côte, et un nom du poster à cheval sur une limite s'allume
ou s'éteint en entier. Un tirage tombe toujours dans la zone telle qu'elle est dessinée.

Ça reste une lecture du poster : une route cachée sous une étiquette ne compte pas, et l'échelle est celle
de la légende (1 mile = 600 px). La fabrication est racontée dans [`tools/`](tools/README.md).

## Lancer le site

Rien à compiler. Il faut juste un serveur web, parce que les modules JavaScript ne se chargent pas
depuis un fichier ouvert en double-clic :

```sh
python3 -m http.server 8000
# puis http://localhost:8000
```

## Le mettre en ligne sur GitHub Pages

Rien à construire : GitHub sert le dépôt tel quel. Tous les chemins sont relatifs, donc le site marche aussi bien
à la racine d'un domaine que sous `/VIMap/`, et `.nojekyll` demande à GitHub de ne rien transformer.

1. **Visibilité.** Avec un compte GitHub gratuit, Pages n'existe que pour les dépôts publics
   (Settings > General > Danger Zone > Change repository visibility). Avec GitHub Pro, le dépôt peut rester privé ;
   le site, lui, est visible par tout le monde.
2. **Activation, une seule fois.** Settings > Pages > Build and deployment : source « Deploy from a branch »,
   branche `main`, dossier `/ (root)`, puis Save.
3. **Adresse.** Quelques minutes plus tard, le site répond sur <https://bibizel.github.io/VIMap/>.
   Ensuite, chaque push sur `main` le met à jour tout seul.

N'importe quel autre hébergement statique fait aussi l'affaire : on envoie le dossier.

## Fichiers

| Chemin | Contenu |
| --- | --- |
| `index.html`, `css/style.css` | La page, et ses quatre mises en page : large, large mais basse (un portable), téléphone debout, téléphone couché |
| `js/app.js` | La phrase, les tiroirs, le largage, l'historique et les liens |
| `js/words.js` | Tout ce que le site raconte : libellés, prépositions, petites phrases |
| `js/zones.js` | Lecture du zonage, filtres, tirage, description d'un point |
| `js/contours.js` | Des cases aux contours lisses |
| `js/map.js` | La carte Leaflet et la montée des eaux |
| `js/canopy.js`, `js/fall.js` | La toile de parachute, et sa chute |
| `js/aerial.js`, `js/postcard.js` | La vue d'avion, et la carte postale |
| `data/` | La grille, le trait de côte, le contour des noms et la liste des lieux (240 Ko en tout) |
| `tiles/` | La carte en tuiles WebP de 512 px, cinq niveaux de zoom |
| `tools/` | Les scripts Python qui ont produit `data/`, `tiles/` et la légende |

## Crédits

- Fond de carte : la carte officielle de Leonida, version à imprimer (5775 × 7900 px), offerte par Rockstar Games sur
  [la page médias de GTA VI](https://www.rockstargames.com/VI/media), ici retouchée (couleurs, légende et sceau effacés).
  Elle reste la propriété de Rockstar Games et Take-Two Interactive, qui
  [tolèrent en général l'usage non commercial par les fans](https://support.rockstargames.com/en-US/articles/7bNaeoMFTV0iUDGhStTXvz)
  mais peuvent demander son retrait à tout moment.
- [Leaflet](https://leafletjs.com) 1.9.4, licence BSD-2-Clause (`vendor/leaflet/LICENSE`).
- [Archivo](https://github.com/Omnibus-Type/Archivo), d'Omnibus-Type, licence SIL Open Font License (`fonts/LICENSE-Archivo.txt`).

VI Map est un projet de fan, sans lien avec Rockstar Games ni Take-Two Interactive.
Grand Theft Auto et GTA sont des marques de Take-Two Interactive.
