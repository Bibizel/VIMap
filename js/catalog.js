// Libellés, pictos et petites phrases. Tout le texte visible du site vit ici.

const svg = (body, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  city: svg('<path d="M3 21h18M5 21V10h4v11M9 21V4h6v17M15 21v-8h4v8"/><path d="M11.2 7.5h1.6M11.2 10.5h1.6M11.2 13.5h1.6M6.4 13h1.2M6.4 16h1.2M16.4 16h1.2"/>'),
  residential: svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10.5h13V10"/><path d="M10 20.5V15h4v5.5"/>'),
  industrial: svg('<path d="M5 21V4.5L7 3l13 4"/><path d="M5 7.5h15M18 7.5v4"/><path d="M16 11.5h4V15h-4z"/><path d="M2.5 21h19"/><path d="M5 11l2-3.5M5 15.5l2-3.5"/>'),
  beach: svg('<path d="M3 12.5a9 9 0 0 1 18 0z"/><path d="M12 3.5v-1M12 12.5l2.5 7.5"/><path d="M2.5 21c3-1.6 6-1.6 9.5 0s6.5 1.6 9.5 0"/>'),
  forest: svg('<path d="M8 3 3.5 10.5h3L3 16h10l-3.5-5.5h3z"/><path d="M8 16v4.5"/><path d="M16.5 6.5l-3.5 5.5h2.4l-2.9 4.4h8l-2.9-4.4H20z"/><path d="M16.5 16.4v4.1"/>'),
  country: svg('<path d="M3 21v-9.5L8 7.5l5 4V21z"/><path d="M6 21v-4.5h4V21"/><path d="M7 11.5h2"/><path d="M15 12.5c2.5 0 5.5-.5 6.5-1M15 16.5c2.5 0 5.5-.6 6.5-1.5M15 20.5c2.5 0 5.5-.6 6.5-1.6"/>'),
  wetland: svg('<path d="M2 19c2.2-1.2 4.3-1.2 6.5 0s4.3 1.2 6.5 0 4.3-1.2 6.5 0"/><path d="M5 16.5V6.5M8.5 16V9.5M5 6.5c1.3.2 1.9 1.3 1.9 2.6S6.3 11.7 5 11.9"/><path d="M12.5 16c.6-1.6 1.9-2.4 3.6-2.4h5.4"/><circle cx="16.2" cy="12.7" r=".9"/>'),
  inland: svg('<path d="M12 3c3.2 4.1 6 7.2 6 10.6a6 6 0 0 1-12 0C6 10.2 8.8 7.1 12 3z"/><path d="M9 14.5c.9 1 1.9 1.4 3 1.4"/>'),
  coast: svg('<path d="M11 20.5c0-4.6 1-8.4 3.1-11.4"/><path d="M14.1 9.1c-.6-2.7-3.6-3.9-6.6-2.9 1.9.1 3.6.9 4.7 2.4"/><path d="M14.1 9.1c1.8-2 4.8-2.1 7-.1-1.8-.4-3.6 0-4.8 1.4"/><path d="M14.1 9.1c-2.7.4-4.6 2.2-5.4 4.6"/><path d="M2 21c2-1 3.6-1 5.5 0"/><path d="M15.5 21c2-1 3.6-1 5.5 0"/>'),
  ocean: svg('<path d="M2 14.5c3.2 0 3.2-3 6.5-3s3.2 3 6.5 3 3.2-3 6.5-3"/><path d="M2 19.5c3.2 0 3.2-3 6.5-3s3.2 3 6.5 3 3.2-3 6.5-3"/><path d="M5.5 9.5C7 6 11 5 13.5 7.5c-2.4-.6-4 .5-4.4 2.2"/>'),
  // points d'intérêt
  air: svg('<path d="M21 15.5v-2l-8-5V4a1.5 1.5 0 0 0-3 0v4.5l-8 5v2l8-2.5v5L8 19.5V21l3.5-1 3.5 1v-1.5L13 18v-5z"/>'),
  race: svg('<path d="M5 21.5V3.5"/><path d="M5 4h13.5l-2.3 4.3 2.3 4.2H5"/><path d="M8.5 4v4.3M12 8.3v4.2M15.5 4v4.3M5 8.3h11.2"/>'),
  golf: svg('<path d="M9 19.5V3l8.5 3.8L9 10.6"/><path d="M3.5 20.5c2-1.3 9-1.3 11 0"/><circle cx="17.5" cy="19.2" r="1.3"/>'),
  prison: svg('<rect x="4" y="3" width="16" height="18" rx="1.2"/><path d="M8.5 3v18M12 3v18M15.5 3v18M4 9.5h16"/>'),
  industry: svg('<path d="M3 21V11.5l5 3v-3l5 3v-3l5 3V4.5h3V21z"/><path d="M7 18h2M12 18h2"/>'),
  farm: svg('<path d="M2.5 21v-8.5l5-4 5 4V21"/><path d="M5.5 21v-4h4v4M6.5 13h2"/><path d="M15.5 21V8.5a2.7 2.7 0 0 1 5.4 0V21"/><path d="M15.5 12.5h5.4M15.5 16.5h5.4M1.5 21h21"/>'),
  leisure: svg('<circle cx="12" cy="10" r="6.8"/><circle cx="12" cy="10" r="1.4"/><path d="M12 3.2v13.6M5.2 10h13.6M7.2 5.2l9.6 9.6M16.8 5.2l-9.6 9.6"/><path d="M8 21.5 12 17l4 4.5"/>'),
  // options
  island: svg('<path d="M2.5 19.5c3.5-2.4 15.5-2.4 19 0"/><path d="M11.5 18.3c0-4 .6-7 2.1-9.2"/><path d="M13.6 9.1c-.5-2.4-3-3.5-5.6-2.6 1.6.1 3 .8 4 2.1"/><path d="M13.6 9.1c1.6-1.8 4.2-1.9 6.2-.1-1.7-.3-3.2.1-4.3 1.3"/>'),
  coastal: svg('<path d="M3 5.5v13M3 5.5c3 0 4.5 1.5 4.5 4.5S6 14.5 3 14.5"/><path d="M10.5 12.5c1.8 0 1.8-2 3.6-2s1.8 2 3.6 2 1.8-2 3.6-2"/><path d="M10.5 17.5c1.8 0 1.8-2 3.6-2s1.8 2 3.6 2 1.8-2 3.6-2"/>'),
  road: svg('<path d="M3.5 16.5v-3.8L6 7h12l2.5 5.7v3.8z"/><circle cx="7.5" cy="16.8" r="1.7"/><circle cx="16.5" cy="16.8" r="1.7"/><path d="M3.5 12.7h17"/>'),
  remote: svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  relief: svg('<path d="M2 20 9 8l4 6.5 3-4.5 6 10z"/><path d="m7.5 10.5 1.5 1 1.5-1"/>'),
  // interface
  dice: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>'),
  link: svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>'),
  zoom: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  eye: svg('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  home: svg('<path d="M4 4h6M4 4v6M20 4h-6M20 4v6M4 20h6M4 20v-6M20 20h-6M20 20v-6"/>'),
  sliders: svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  chevron: svg('<path d="m8 10 4 4 4-4"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>'),
  book: svg('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/><path d="M9 7.5h6M9 11h4"/>'),
  exit: svg('<path d="M7 17 17 7M9.5 7H17v7.5"/>'),
  north: svg('<path d="M12 3 7.5 20 12 16l4.5 4z"/>'),
};

// Milieux : l'ordre suit la lecture « du cœur de la ville vers le large ».
export const TERRAINS = [
  { id: 5, key: 'city', label: 'Centre-ville', hint: 'Buildings, artères, néons' },
  { id: 6, key: 'residential', label: 'Quartiers résidentiels', hint: 'Pavillons, lotissements, marinas' },
  { id: 7, key: 'industrial', label: 'Industrie & aéroports', hint: 'Ports, pistes, carrière, usines' },
  { id: 4, key: 'beach', label: 'Plage', hint: 'Sable chaud et serviettes' },
  { id: 9, key: 'country', label: 'Campagne', hint: 'Fermes, champs, chemins de terre' },
  { id: 8, key: 'forest', label: 'Forêt', hint: 'Bois, collines, nature sauvage' },
  { id: 10, key: 'wetland', label: 'Marais & mangroves', hint: 'Bayous, roseaux, alligators' },
  { id: 3, key: 'inland', label: 'Lacs & rivières', hint: 'Eau douce, berges, canaux' },
  { id: 2, key: 'coast', label: 'Lagons & côtes', hint: 'Eaux turquoise près du rivage' },
  { id: 1, key: 'ocean', label: 'Haute mer', hint: 'Le grand bleu, loin du bord' },
];

export const OPTIONS = [
  { key: 'island', bit: 1, label: 'Sur une île', hint: 'Keys, îlots, Vice Beach…' },
  { key: 'coastal', bit: 2, label: 'Bord de mer', hint: 'À moins de 400 m de la mer' },
  { key: 'road', bit: 4, label: 'Accessible en voiture', hint: 'À moins de 40 m d’une route' },
  { key: 'remote', bit: 8, label: 'Loin de tout', hint: 'À plus de 150 m de toute route' },
  { key: 'relief', bit: 16, label: 'En hauteur', hint: 'Collines de Lummox et Kelly Nord' },
];
// « En hauteur » n'a de sens que sur la terre ferme, idem pour « loin de tout ».

export const POI_CATS = [
  { key: 'air', label: 'Aéroports' },
  { key: 'race', label: 'Circuits' },
  { key: 'golf', label: 'Golfs' },
  { key: 'prison', label: 'Prisons' },
  { key: 'industry', label: 'Industrie' },
  { key: 'farm', label: 'Fermes & ranchs' },
  { key: 'leisure', label: 'Loisirs' },
];

// Les 6 régions officielles de Leonida + leurs morceaux sur ce poster.
export const REGIONS = [
  { key: 'r-vicecity', name: 'Vice City', from: ['vicecity'] },
  { key: 'r-keys', name: 'Leonida Keys', from: ['keys'] },
  { key: 'r-grassrivers', name: 'Grassrivers', from: ['grassrivers', 'pelicanvalley', 'cottonmouth', 'pelicanriver', 'watsonbay'] },
  { key: 'r-gellhorn', name: 'Port Gellhorn', from: ['portgellhorn', 'gellhorn', 'wildhog'] },
  { key: 'r-ambrosia', name: 'Ambrosia', from: ['ambrosia', 'frogswater'] },
  { key: 'r-kalaga', name: 'Mount Kalaga', from: ['kalaga', 'manifest'] },
];

export const GROUPS = [
  { key: 'district', label: 'Vice City, quartiers & îles', test: p => p.parent === 'vicecity' },
  { key: 'town', label: 'Villes & bourgades', test: p => p.kind === 'town' && p.key !== 'grassrivers' },
  { key: 'island', label: 'Îles & keys', test: p => p.kind === 'island' && p.parent !== 'vicecity' },
  { key: 'nature', label: 'Parcs, marais & canyons', test: p => p.kind === 'nature' || p.key === 'grassrivers' },
  { key: 'water_in', label: 'Lacs & rivières', test: p => p.kind === 'water_in' },
  { key: 'water', label: 'Baies, détroits & océans', test: p => p.kind === 'water' },
  { key: 'poi', label: 'Lieux précis', test: p => p.kind === 'poi' },
];

export const KIND_LABEL = {
  county: 'comté', city: 'ville', district: 'quartier', town: 'ville', island: 'île', nature: 'nature',
  water: 'eaux', water_in: 'eau douce', poi: 'lieu', region: 'région',
};

// Les cartes postales ont leur petit mot. Ton : Leonida, donc pas tout à fait sobre.
export const QUIPS = {
  city: [
    'J’ai payé 14 $ un jus de goyave. Je regrette tout, sauf la vue.',
    'Trois sirènes, deux klaxons, un type en rollers avec un iguane. Mardi normal.',
    'Ici même les pigeons ont un agent et une ligne de merch.',
    'Le voiturier m’a rendu une autre voiture. Franchement, elle est mieux.',
  ],
  residential: [
    'Chaque jardin a son flamant rose en plastique. Je crois que c’est la loi.',
    'Le voisin tond sa pelouse à 2 h du matin. Personne ne pose de questions.',
    'Barbecue, piscine hors-sol, drapeau géant. Le rêve leonidien coché.',
    'Un chien m’a suivi sur trois rues. Il a l’air de savoir où on va.',
  ],
  industrial: [
    'Ça sent le kérosène et les mauvaises décisions.',
    'Un conteneur était ouvert. Je n’ai rien vu, rien entendu.',
    'Le vigile dort. Le chien de garde aussi. Coïncidence ?',
    'Les grues bougent toutes seules la nuit. On m’a dit de ne pas demander.',
  ],
  beach: [
    'Coup de soleil niveau homard. Zéro regret.',
    'Quelqu’un a enterré un truc ici. Je n’ai pas creusé. Pas encore.',
    'Un mec vend des noix de coco « artisanales ». Elles sont en plastique.',
    'La mer est à 28 °C, l’ambiance à 35, mon mental à 12.',
  ],
  country: [
    'Un tracteur m’a doublé. Il conduisait mieux que moi.',
    'Les vaches me jugent. Fort.',
    'Panneau « Propriété privée » criblé de plombs. Message reçu.',
    'J’ai acheté des oranges à un stand sans vendeur. J’ai laissé un billet et ma dignité.',
  ],
  forest: [
    'Pas de réseau. Juste moi, les pins et un bruit que je préfère ignorer.',
    'J’ai croisé un ermite qui vend des CD gravés. J’en ai pris deux.',
    'Le sentier s’arrête net. Le GPS dit « bonne chance ».',
    'Trouvé une caravane abandonnée. Elle n’était pas si abandonnée que ça.',
  ],
  wetland: [
    'L’alligator du coin a l’air sympa. De loin. De très loin.',
    'Les moustiques ont voté : je suis le buffet.',
    'L’hydroglisseur fait un bruit d’enfer. J’en veux un.',
    'Il y a des yeux dans l’eau. Plein d’yeux.',
  ],
  inland: [
    'L’eau est calme. Trop calme.',
    'Pêche du jour : une botte, un téléphone et un mystère.',
    'Le panneau dit « Baignade interdite ». Le panneau a des traces de dents.',
    'Un ponton, une glacière, zéro problème. Pour l’instant.',
  ],
  coast: [
    'Jet-ski loué. Jet-ski pas rendu.',
    'Un dauphin m’a regardé de haut. Sérieusement.',
    'L’eau est si claire que j’ai vu mes clés au fond. Je les laisse.',
    'Un yacht passe, quelqu’un m’envoie un bisou. Je pense que c’était pour le dauphin.',
  ],
  ocean: [
    'Plus de terre en vue. Très bonne nouvelle ou très mauvaise.',
    'Si tu lis ça, envoie un bateau. Ou une pizza.',
    'Le cargo au loin klaxonne. Je crois qu’il se moque.',
    'Ici le Wi-Fi s’appelle « Bon courage ».',
  ],
};

export const STAMP_FOR = {
  city: 'skyline', residential: 'flamingo', industrial: 'skyline', beach: 'palm', country: 'pines',
  forest: 'pines', wetland: 'gator', inland: 'gator', coast: 'palm', ocean: 'wave',
};

// Petites vignettes de timbre, dessinées à la main (viewBox 60 × 70).
export const STAMPS = {
  palm: `<rect width="60" height="70" fill="#FFC845"/><circle cx="40" cy="30" r="13" fill="#FF8A4C"/>
    <path d="M0 52h60v18H0z" fill="#19A7B8"/><path d="M0 52c8-3 14 3 22 0s14 3 22 0 12 3 16 0v6H0z" fill="#8FDCC2"/>
    <path d="M22 60c1-12 3-22 8-31" stroke="#0B2E35" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M30 29c-3-6-11-8-17-4 5 0 9 1 12 4M30 29c4-5 12-5 17-1-5-1-9 0-12 3M30 29c-5 1-9 5-10 10M30 29c5 0 9 3 11 8" stroke="#0B2E35" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  skyline: `<rect width="60" height="70" fill="#FF8A4C"/><rect y="0" width="60" height="24" fill="#FFC845"/><circle cx="30" cy="36" r="14" fill="#FFF3E1"/>
    <path d="M0 70V46h8V38h7v8h5V28h9v14h6v-8h8v12h5V36h8v34z" fill="#0B2E35"/>
    <path d="M23 34h3M23 39h3M47 42h2M11 50h2" stroke="#FFC845" stroke-width="2"/>`,
  gator: `<rect width="60" height="70" fill="#8FDCC2"/><rect y="0" width="60" height="30" fill="#FFF3E1"/>
    <path d="M0 44c10-4 20 4 30 0s20 4 30 0v26H0z" fill="#19A7B8"/>
    <path d="M10 44c4-5 10-7 16-6l20 2c3 0 5 2 5 4H10z" fill="#0B2E35"/><circle cx="22" cy="38" r="2" fill="#FFC845"/>
    <path d="M8 44V22M13 44V28M50 44V24" stroke="#0B2E35" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="6" y="16" width="4" height="9" rx="2" fill="#7A4B2A"/><rect x="48" y="18" width="4" height="9" rx="2" fill="#7A4B2A"/>`,
  pines: `<rect width="60" height="70" fill="#FFF3E1"/><circle cx="44" cy="20" r="9" fill="#FFC845"/>
    <path d="M0 50 18 30l12 12 10-8 20 16v20H0z" fill="#8FDCC2"/>
    <path d="M16 18 6 38h6L4 52h24l-8-14h6z" fill="#0B2E35"/><path d="M16 52v8" stroke="#0B2E35" stroke-width="3"/>
    <path d="M38 30l-7 13h4l-6 10h18l-6-10h4z" fill="#1F6F5C"/><path d="M38 53v7" stroke="#0B2E35" stroke-width="3"/>
    <path d="M0 60h60v10H0z" fill="#1F6F5C"/>`,
  flamingo: `<rect width="60" height="70" fill="#8FDCC2"/><circle cx="12" cy="14" r="7" fill="#FFC845"/>
    <path d="M30 18c-5 0-7 5-4 9 2 3 6 5 5 10-1 4-7 5-9 2" stroke="#EE6F8C" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M30 18c3 0 5 2 6 4l-4 1" fill="#EE6F8C"/><path d="M35 22l3 3" stroke="#0B2E35" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="34" cy="42" rx="12" ry="7" fill="#EE6F8C"/>
    <path d="M32 49v15M36 49l-1 8 5 3" stroke="#0B2E35" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M0 64h60v6H0z" fill="#19A7B8"/>`,
  wave: `<rect width="60" height="70" fill="#FFF3E1"/><circle cx="46" cy="16" r="8" fill="#FF8A4C"/>
    <path d="M0 40c10-16 30-20 38-8-8-3-14 0-14 7 0 6 8 8 14 4 2 6-4 12-14 12H0z" fill="#19A7B8"/>
    <path d="M0 56c10-4 20 4 30 0s20 4 30 0v14H0z" fill="#0B2E35"/>`,
};
