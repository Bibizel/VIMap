// Tout ce que le site raconte : les milieux, les lieux, les conditions, et comment on les dit.

// Dans l'ordre de la légende. `say` complète « Largue-moi… ».
export const TERRAINS = [
  { id: 5, side: 'land', label: 'Centre-ville', say: 'en centre-ville' },
  { id: 6, side: 'land', label: 'Résidentiel', say: 'dans un quartier résidentiel' },
  { id: 7, side: 'land', label: 'Industriel', say: 'en zone industrielle' },
  { id: 4, side: 'land', label: 'Plage', say: 'sur une plage' },
  { id: 9, side: 'land', label: 'Campagne', say: 'en pleine campagne' },
  { id: 8, side: 'land', label: 'Forêt', say: 'dans une forêt' },
  { id: 11, side: 'land', label: 'Montagne', say: 'en montagne' },
  { id: 10, side: 'land', label: 'Marais', say: 'dans les marais' },
  { id: 3, side: 'water', label: 'Lac, rivière', say: 'dans un lac ou une rivière' },
  { id: 2, side: 'water', label: 'Près du bord', say: 'à portée de nage' },
  { id: 1, side: 'water', label: 'Haute mer', say: 'en haute mer' },
];
export const TERRAIN = Object.fromEntries(TERRAINS.map(t => [t.id, t]));

export const SIDES = {
  land: { label: 'Toute la terre ferme', say: 'sur la terre ferme', ids: TERRAINS.filter(t => t.side === 'land').map(t => t.id) },
  water: { label: 'Toute l’eau', say: 'dans l’eau', ids: TERRAINS.filter(t => t.side === 'water').map(t => t.id) },
};

export const CONDITIONS = [
  { bit: 4, label: 'Près d’une route', hint: 'Une route à moins de 40 m.', say: 'près d’une route', against: 8 },
  { bit: 8, label: 'Loin des routes', hint: 'Rien à moins de 150 m. Prévois de marcher.', say: 'loin des routes', against: 4 },
  { bit: 2, label: 'Au bord de la mer', hint: 'La mer à moins de 450 m.', say: 'au bord de la mer', against: 0 },
  { bit: 1, label: 'Sur une île', hint: 'Les Keys, Vice Beach, les îlots du nord.', say: 'sur une île', against: 0 },
];

export const CATS = [
  { key: 'air', label: 'Un aéroport', say: 'dans un aéroport' },
  { key: 'prison', label: 'Une prison', say: 'dans une prison' },
  { key: 'race', label: 'Un circuit', say: 'sur un circuit' },
  { key: 'golf', label: 'Un golf', say: 'sur un golf' },
  { key: 'farm', label: 'Une ferme ou un ranch', say: 'chez un fermier' },
  { key: 'industry', label: 'Une usine, une carrière', say: 'sur un site industriel' },
  { key: 'leisure', label: 'Un lieu de sortie', say: 'là où les gens sortent' },
];

// Les six régions de Leonida, avec leurs morceaux sur ce poster.
export const REGIONS = [
  { key: 'r-vicecity', name: 'Vice City', pre: 'à', from: ['vicecity'] },
  { key: 'r-keys', name: 'Leonida Keys', pre: 'dans les', from: ['keys'] },
  { key: 'r-grassrivers', name: 'Grassrivers', pre: 'dans les', from: ['grassrivers', 'cottonmouth', 'pelicanriver', 'watsonbay'] },
  { key: 'r-gellhorn', name: 'Port Gellhorn', pre: 'autour de', from: ['portgellhorn', 'gellhorn', 'wildhog'] },
  { key: 'r-ambrosia', name: 'Ambrosia', pre: 'autour d’', from: ['ambrosia', 'frogswater'] },
  { key: 'r-kalaga', name: 'Mount Kalaga', pre: 'autour de', from: ['kalaga', 'manifest'] },
];

// Les tiroirs de la liste des lieux. Un même nom ne sort qu'une fois par tiroir.
const HIDDEN = new Set(['port', 'leaflinks_golf']); // déjà là sous le même nom, comme quartier ou comme île
export const GROUPS = [
  { label: 'Les comtés', test: p => p.kind === 'county' && p.key !== 'keys' },
  { label: 'Vice City, quartier par quartier', test: p => p.parent === 'vicecity' },
  { label: 'Villes et bourgades', test: p => p.kind === 'town' && p.key !== 'grassrivers' },
  { label: 'Îles et keys', test: p => p.kind === 'island' && p.parent !== 'vicecity' },
  { label: 'Parcs, canyons et marais', test: p => p.kind === 'nature' },
  { label: 'Lacs et rivières', test: p => p.kind === 'water_in' || p.key === 'moreauriver' },
  { label: 'Baies et océans', test: p => p.kind === 'water' && p.key !== 'moreauriver' },
  { label: 'Adresses précises', test: p => p.kind === 'poi' && !HIDDEN.has(p.key) },
];

// Ce qu'on met devant le nom d'un lieu : « à Capri », « sur Starfish Island », « dans l'Atlantic Ocean ».
const PRE = {
  decor: 'dans', leaflinks: 'à', belpoint: 'à', wildhog: 'à', draper: 'sur', grassrivers: 'dans les', pelicanvalley: 'dans',
  kalaga: 'dans le', barebone: 'dans le', atlantic: 'dans l’', gulf: 'dans le', straits: 'dans les', vicebay: 'dans la',
  moreauriver: 'dans la', nehrling: 'dans la', emeraldriver: 'dans l’', pelicanriver: 'dans la',
  thrillbilly: 'au', mounthailes: 'au', alliedcrystal: 'chez', quarry: 'dans', datacenter: 'au', howedairy: 'chez', tucker: 'chez',
  scrumpy: 'chez', tallalokoresort: 'au', oceanarium: 'au', flam: 'au', fleamarket: 'au', gellhornraceway: 'sur', boonespeedway: 'sur',
  stateprison: 'à la', powerstation: 'à la',
};

export function before(p) {
  if (p.pre) return p.pre;
  if (PRE[p.key]) return PRE[p.key];
  if (p.kind === 'island') return /(Islands|Keys|Sandbars)$/.test(p.name) ? 'sur les' : 'sur';
  if (p.kind === 'county') return p.key === 'keys' ? 'dans les' : 'dans';
  if (p.kind === 'nature' || p.kind === 'water' || p.kind === 'water_in') return 'dans';
  return 'à';
}

// « de Capri », « d'Ambrosia », « des Zephyr Islands », « du Vice City Oceanarium », « de l'Emerald River ».
export function of(p) {
  const pre = before(p);
  if (/les$/.test(pre)) return `des ${p.name}`;
  if (pre === 'au' || /le$/.test(pre)) return `du ${p.name}`;
  if (/la$/.test(pre)) return `de la ${p.name}`;
  if (/l’$/.test(pre)) return `de l’${p.name}`;
  if (pre === 'chez') return `de chez ${p.name}`;
  return /^[AEIOUÉ]/.test(p.name) ? `d’${p.name}` : `de ${p.name}`;
}

export const glue = (pre, name) => (/’$/.test(pre) ? pre + name : `${pre} ${name}`);

export const list = (parts, word) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${word} ${parts[parts.length - 1]}`;

// Le mot au dos de la carte, écrit par quelqu'un qui vient de tomber là.
export const NOTES = {
  5: [
    'Atterri sur un toit-terrasse. On m’a facturé l’entrée.',
    'Personne n’a levé la tête. Grande ville.',
    'J’ai laissé la toile sur une place de parking. Le parcmètre tourne.',
    'Un type m’a demandé si j’étais le DJ. J’ai dit oui.',
    'Le loyer du quartier a augmenté pendant la descente.',
  ],
  6: [
    'Atterri dans une piscine. Pas la mienne.',
    'Le voisin filme. Le voisin filme toujours.',
    'La copropriété m’a déjà envoyé un courrier.',
    'J’ai écrasé un flamant rose. En plastique, je crois.',
    'Un chien me suit depuis trois rues. Il a l’air de savoir où on va.',
  ],
  7: [
    'Accès interdit au public. Tant mieux, je déteste les visites guidées.',
    'Le vigile a regardé la toile, puis moi, puis l’heure.',
    'Ça sent le kérosène et les heures sup.',
    'Un conteneur était ouvert. Je n’ai rien vu.',
    'Tout le monde porte un casque, sauf moi. C’est moi qui tombe du ciel.',
  ],
  4: [
    'Atterri sur une serviette. Elle était occupée.',
    'Du sable partout. Vraiment partout.',
    'Un gamin a voulu m’acheter la toile. On négocie.',
    'Coup de soleil avant même de toucher le sol.',
    'Le sauveteur m’a mis quatre sur dix.',
  ],
  9: [
    'Les vaches ont vu pire.',
    'Le fermier m’a demandé si j’étais du gouvernement.',
    'Le panneau dit propriété privée. Le panneau a des trous.',
    'Un tracteur est passé il y a deux heures. Grosse journée.',
    'J’ai demandé la ville la plus proche. Il a ri.',
  ],
  8: [
    'La toile est restée dans l’arbre. Moi aussi, un moment.',
    'Pas de réseau. Je cherche encore l’inconvénient.',
    'Quelque chose a bougé. J’ai décidé que c’était le vent.',
    'Le sentier s’arrête ici. Personne n’a su me dire pourquoi.',
    'Il y a une caravane abandonnée. La lumière est allumée.',
  ],
  11: [
    'Belle vue. C’est à peu près tout ce qu’il y a.',
    'Descendu en parachute, je remonte à pied. J’ai mal calculé.',
    'Un randonneur m’a dit bonjour comme si c’était normal.',
    'L’écho répond, mais pas la même chose.',
    'J’ai planté un drapeau. C’était une chaussette.',
  ],
  10: [
    'Il y a des yeux dans l’eau. Ils vont par deux.',
    'Les moustiques étaient prévenus.',
    'J’ai perdu une chaussure. Quelque chose l’a mangée.',
    'Le sol n’en est pas un.',
    'Un hydroglisseur est passé. Il n’a pas ralenti, il a salué.',
  ],
  3: [
    'L’eau est bonne. Le panneau dit le contraire.',
    'Un pêcheur m’a remonté. Il espérait mieux.',
    'Eau douce. La faune, moins.',
    'La toile flotte. C’est déjà ça.',
    'Le panneau Baignade interdite a des traces de dents.',
  ],
  2: [
    'J’ai pied. Presque.',
    'Un jet-ski m’a frôlé deux fois. Il m’avait vu la première.',
    'L’eau est à 28. Ça console.',
    'Le bord est juste là. Il y était déjà il y a une heure.',
    'Un yacht m’a contourné. Avec mépris, mais il m’a contourné.',
  ],
  1: [
    'Rien à l’horizon. J’ai vérifié les quatre.',
    'Si tu lis ça, amène un bateau.',
    'Un cargo est passé. Il a klaxonné.',
    'Je confirme, c’est mouillé.',
    'Le pilote m’a dit « tu verras bien ». Je vois surtout de l’eau.',
  ],
};
