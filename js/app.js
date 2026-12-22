// VI Map : on complète une phrase, l'eau monte sur tout ce qui ne colle pas, et on est largué dans ce qui reste.

import { TERRAINS, TERRAIN, SIDES, CONDITIONS, CATS, REGIONS, GROUPS, before, glue, list } from './words.js';
import { loadZones, formatArea, KM2_PER_CELL } from './zones.js';
import { MapView } from './map.js';
import { canopy, gores } from './canopy.js';
import { postcard, title } from './postcard.js';
import { fall } from './fall.js';
import { aerial } from './aerial.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/'/g, '’').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Les trois mises en page de style.css : couché (téléphone à l'horizontale), debout (la mer en haut), ou large.
const lying = () => matchMedia('(max-height: 500px) and (min-width: 560px)').matches;
const standing = () => !lying() && matchMedia('(max-width: 859px)').matches;
const small = () => lying() || standing();
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();
const sum = (counts, ids) => ids.reduce((n, id) => n + counts[id], 0);
const area = cells => (cells ? formatArea(cells * KM2_PER_CELL) : 'rien');

const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('vimap.' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('vimap.' + k, JSON.stringify(v));
    } catch {
      /* stockage indisponible : tant pis, on oublie */
    }
  },
};

let zones, view;
let state = clean(store.get('filters', null));
let spots = store.get('carnet', []);
spots = Array.isArray(spots) ? spots.filter(s => s && Number.isInteger(s.x) && Number.isInteger(s.y)).slice(0, 40) : [];
let counter = Number(store.get('counter', 0)) || 0;
let opened = null; // le tiroir ouvert : terrain, place, condition ou spots
let current = null; // { spot, desc } du dernier point de chute montré
let busy = false;
let ebbed = false; // l'eau s'est retirée : on regarde un point de chute
let ownHash = '';

// ------------------------------------------------------------ les filtres

// terrains : 'land' (toute la terre), 'water' (toute l'eau) ou des numéros de milieux.
function clean(s) {
  s = s && typeof s === 'object' ? s : {};
  const arr = v => (Array.isArray(v) ? v : []);
  let terrains = arr(s.terrains).filter(t => t in SIDES || t in TERRAIN);
  if (!terrains.length) terrains = s.domain === 'water' ? ['water'] : s.domain === 'any' ? ['land', 'water'] : ['land'];
  return { terrains, places: arr(s.places), cats: arr(s.cats), flags: s.flags & 15, balance: s.balance !== false };
}

function expand(s) {
  return {
    groups: s.terrains.map(t => SIDES[t]?.ids || [t]),
    places: s.places.flatMap(k => REGIONS.find(r => r.key === k)?.from || k),
    cats: s.cats,
    flags: s.flags,
    balance: s.balance,
  };
}

// une grille de brouillon, pour compter sans toucher à celle qui est affichée
let draft = null;
const spare = () => (draft ||= new Uint8Array(zones.N));

const flip = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

// L'état après un clic sur un choix. Sert aussi à l'aperçu au survol.
function after(kind, key) {
  const n = structuredClone(state);
  if (kind === 'terrain') {
    const t = +key;
    n.terrains = flip(n.terrains.filter(x => x !== TERRAIN[t].side), t);
  } else if (kind === 'side') {
    n.terrains = n.terrains.includes(key) ? n.terrains.filter(x => x !== key) : [...n.terrains.filter(x => !SIDES[key].ids.includes(x)), key];
  } else if (kind === 'cat') {
    n.cats = flip(n.cats, key);
    if (n.cats.includes(key)) reach(n, { cats: [key] });
  } else if (kind === 'place') {
    n.places = flip(n.places, key);
    if (n.places.includes(key)) reach(n, { places: [key] });
  } else if (kind === 'condition') {
    const c = CONDITIONS.find(c => c.bit === +key);
    n.flags = (n.flags ^ c.bit) & ~(n.flags & c.bit ? 0 : c.against);
  } else if (kind === 'balance') n.balance = !n.balance;
  if (!n.terrains.length) n.terrains = ['land'];
  return n;
}

// Choisir un lac après « sur la terre ferme » ne donnerait rien : la phrase passe à l'eau avec lui, et inversement.
function reach(n, only) {
  const { tAll } = zones.evaluate(expand({ terrains: ['land'], places: [], cats: [], flags: 0, ...only }), spare());
  const has = side => sum(tAll, SIDES[side].ids) > 0;
  const wants = side => expand(n).groups.flat().some(t => SIDES[side].ids.includes(t));
  if (['land', 'water'].some(side => has(side) && wants(side))) return;
  const side = has('land') ? 'land' : 'water';
  n.terrains = n.places.length + n.cats.length === 1 ? [side] : [...n.terrains, side];
}

// ------------------------------------------------------------ la phrase

const placeOf = k => REGIONS.find(r => r.key === k) || zones.byKey.get(k);

const SAY = {
  terrain() {
    const t = state.terrains;
    if (t.includes('land') && t.includes('water')) return esc('sur terre ou dans l’eau');
    const order = ['land', ...SIDES.land.ids, 'water', ...SIDES.water.ids];
    return esc(list(order.filter(x => t.includes(x)).map(x => (SIDES[x] || TERRAIN[x]).say), 'ou'));
  },
  place() {
    const cats = list(CATS.filter(c => state.cats.includes(c.key)).map(c => esc(c.say)), 'ou');
    const names = state.places.map(placeOf).filter(Boolean);
    const shown = names.length > 3 ? names.slice(0, 2) : names;
    const said = shown.map(p => glue(esc(before(p)), `<span class="caps">${esc(p.name)}</span>`));
    if (names.length > 3) said.push(`${names.length - 2} autres coins`);
    return [cats, list(said, 'ou')].filter(Boolean).join(', ') || 'n’importe où en Leonida';
  },
  condition: () => esc(list(CONDITIONS.filter(c => state.flags & c.bit).map(c => c.say), 'et')) || 'peu importe le reste',
};

function writePhrase() {
  for (const a of $$('#phrase [data-open]')) a.innerHTML = SAY[a.dataset.open]();
  fitPhrase();
}

// La phrase est écrite aussi gros que possible, sans dépasser quatre lignes, puis cinq.
function fitPhrase() {
  const el = $('#phrase');
  for (const [size, lines] of [['l', 4], ['m', 5], ['s', Infinity]]) {
    el.dataset.size = size;
    const { height, paddingTop, lineHeight } = getComputedStyle(el);
    if (parseFloat(height) - parseFloat(paddingTop) < (lines + 0.5) * parseFloat(lineHeight)) break;
  }
}

const pristine = () => JSON.stringify(state) === JSON.stringify(clean(null));

// ------------------------------------------------------------ les tiroirs

const DRAWERS = {};

function choice(kind, key, body, className) {
  return `<button type="button" class="${className}" role="checkbox" aria-checked="false" data-kind="${kind}" data-key="${esc(key)}">${body}</button>`;
}
const row = (kind, key, label, note = '') =>
  choice(kind, key, `${esc(label)}<span class="num"></span>${note && `<span class="row__note">${esc(note)}</span>`}`, 'row');

DRAWERS.terrain = {
  build(el) {
    const side = key =>
      row('side', key, SIDES[key].label) +
      `<div class="legend legend--${key}">${TERRAINS.map((t, i) =>
        t.side === key ? choice('terrain', t.id, `<i class="swatch" style="--i:${i}"></i><span>${t.label}<span class="num"></span></span>`, 'cell') : '',
      ).join('')}</div>`;
    el.innerHTML = side('land') + side('water');
  },
};

DRAWERS.condition = {
  build(el) {
    el.innerHTML =
      CONDITIONS.map(c => row('condition', c.bit, c.label, c.hint)).join('') +
      `<div class="balance">${row('balance', '1', 'Chaque milieu a sa chance', 'Décoché, le plus grand gagne presque toujours.')}</div>`;
  },
  update(el) {
    $('.balance', el).hidden = state.terrains.length < 2;
  },
};

DRAWERS.place = {
  build(el) {
    const all = zones.places.filter(p => p.cells > 0 && p.kind !== 'city');
    const drawers = [
      { label: 'Un type d’endroit', rows: CATS.map(c => ['cat', c.key, c.label]) },
      { label: 'Les six régions', rows: REGIONS.map(r => ['place', r.key, r.name]) },
      ...GROUPS.map(g => ({ label: g.label, rows: all.filter(g.test).map(p => ['place', p.key, p.name]) })),
    ];
    this.pool = drawers.flatMap(d => d.rows.map(r => ({ r, from: d.label, f: fold(r[2]) })));
    el.innerHTML =
      `<input class="search" id="search" type="search" placeholder="Capri, une prison, Starfish…" autocomplete="off" spellcheck="false" aria-label="Chercher un lieu de Leonida">` +
      `<div class="found" hidden></div><div class="picked"></div>` +
      drawers.map(d => `<details name="lieux"><summary>${esc(d.label)}</summary>${d.rows.map(r => row(...r)).join('')}</details>`).join('');
    const input = $('.search', el);
    input.addEventListener('input', () => this.search(el, input.value));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') $('.found .row', el)?.click();
      if (e.key === 'Escape' && input.value) {
        e.stopPropagation();
        input.value = '';
        this.search(el, '');
      }
    });
  },
  search(el, text) {
    const words = fold(text.trim()).split(/\s+/).filter(Boolean);
    const rank = it => (it.f.startsWith(words[0]) ? 0 : it.f.split(/[\s-]+/).some(w => w.startsWith(words[0])) ? 1 : 2);
    const hits = words.length
      ? this.pool.filter(it => words.every(w => it.f.includes(w))).sort((a, b) => rank(a) - rank(b)).slice(0, 12)
      : [];
    const box = $('.found', el);
    box.hidden = !words.length;
    box.innerHTML = hits.map(it => row(...it.r, it.from)).join('') || '<p class="none">Aucun coin de Leonida ne s’appelle comme ça.</p>';
    el.classList.toggle('is-searching', words.length > 0);
    tick(el);
  },
  update(el) {
    $('.picked', el).innerHTML =
      CATS.filter(c => state.cats.includes(c.key)).map(c => row('cat', c.key, c.label)).join('') +
      state.places.map(placeOf).filter(Boolean).map(p => row('place', p.key, p.name)).join('');
  },
};

DRAWERS.spots = {
  build() {},
  update(el) {
    const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
    el.innerHTML = spots.length
      ? spots.map((s, i) =>
          `<button type="button" class="row" data-spot="${i}">${esc(s.name)}<span class="num">n° ${s.n}, ${day.format(new Date(s.at))}</span>` +
          `<span class="row__note">${esc([TERRAIN[s.t]?.label, s.county !== s.name && s.county].filter(Boolean).join(', '))}</span></button>`,
        ).join('') + '<p class="none"><button type="button" class="link" id="forget">Tout oublier</button></p>'
      : '<p class="none">Personne n’est encore tombé. Les dix, vingt, quarante derniers largages s’afficheront ici.</p>';
  },
};

// Coche ce qui est choisi et affiche ce que chaque choix donnerait.
function tick(el) {
  const res = zones.last;
  for (const b of $$('[data-kind]', el)) {
    const { kind, key } = b.dataset;
    let on, n;
    if (kind === 'terrain') [on, n] = [state.terrains.includes(+key), res.tAll[key]];
    else if (kind === 'side') [on, n] = [state.terrains.includes(key), sum(res.tAll, SIDES[key].ids)];
    else if (kind === 'cat') [on, n] = [state.cats.includes(key), res.catCount[zones.catKeys.indexOf(key)]];
    else if (kind === 'place') [on, n] = [state.places.includes(key), zones.countFor(expand({ ...state, places: [key] }).places)];
    else if (kind === 'condition') {
      on = !!(state.flags & key);
      const rival = CONDITIONS.find(c => c.bit === +key).against & state.flags;
      n = on ? res.total : rival ? zones.evaluate(expand(after(kind, key)), spare()).total : res.flagCount[Math.log2(key)];
    }
    else on = state.balance;
    b.setAttribute('aria-checked', String(on));
    const num = $('.num', b);
    if (n !== undefined) num.textContent = area(n);
    b.classList.toggle('is-dry', n === 0);
  }
}

function open(name) {
  opened = name;
  const el = $('#drawer');
  for (const d of $$('.drawer > section')) d.hidden = d.dataset.name !== name;
  if (name) {
    let sec = $(`section[data-name="${name}"]`, el);
    if (!sec) {
      sec = document.createElement('section');
      sec.dataset.name = name;
      el.append(sec);
      DRAWERS[name].build(sec);
    }
    DRAWERS[name].update?.(sec);
    tick(sec);
    el.scrollTop = 0;
  }
  for (const a of $$('#phrase [data-open]')) a.setAttribute('aria-expanded', String(a.dataset.open === name));
  $('#spots').setAttribute('aria-expanded', String(name === 'spots'));
  document.body.classList.toggle('has-drawer', !!name);
}

// ------------------------------------------------------------ l'eau

const total = n => `<b>${n}</b>`;
function stat(res) {
  if (!res.total) return `${total('0 km²')} Ces envies ne se croisent nulle part. Lâches-en une.`;
  const n = total(formatArea(res.km2));
  if (!res.wet) return `${n} au sec. Tout le reste est sous l’eau.`;
  if (res.wet === res.total) return `${n} de flotte. Prends une bouée.`;
  return `${n} en vue, dont ${area(res.wet)} dans l’eau.`;
}

// L'eau couvre ce qui n'est pas tirable, ou se retire pour qu'on voie où l'on est tombé.
function water(low) {
  ebbed = low;
  view.ebb(low);
}

function refresh() {
  const res = zones.evaluate(expand(state));
  view.show(zones.mask, res);
  water(false);
  store.set('filters', state);
  writePhrase();
  $('#stat').innerHTML = stat(res) + (pristine() ? '' : ' <button type="button" class="link" id="reset">Tout effacer</button>');
  $('#go').classList.toggle('is-stuck', !res.total);
  $('#spots').textContent = spots.length ? `Points de chute (${spots.length})` : 'Points de chute';
  const sec = opened && $(`section[data-name="${opened}"]`);
  if (sec) {
    DRAWERS[opened].update?.(sec);
    tick(sec);
  }
}

function choose(b) {
  state = after(b.dataset.kind, b.dataset.key);
  hideCard();
  refresh();
}

// Au survol d'un choix, la carte montre ce qu'il donnerait. Juste après un clic, on laisse le résultat en place.
function previews(panel) {
  let timer = 0;
  let muted = null;
  let shown = false;
  const target = e => (e.pointerType === 'mouse' ? e.target.closest('[data-kind]') : null);
  const same = (a, b) => a && b && a.dataset.kind === b.dataset.kind && a.dataset.key === b.dataset.key;
  const restore = () => {
    if (!shown) return;
    shown = false;
    view.show(zones.mask, zones.last);
    view.ebb(ebbed);
  };
  panel.addEventListener('pointerover', e => {
    const b = target(e);
    if (!b || b.contains(e.relatedTarget) || busy) return;
    clearTimeout(timer);
    if (same(b, muted)) return;
    muted = null;
    timer = setTimeout(() => {
      const next = expand(after(b.dataset.kind, b.dataset.key));
      const res = zones.evaluate(next, spare());
      view.show(spare(), res);
      view.ebb(false);
      shown = true;
    }, 70);
  });
  panel.addEventListener('pointerout', e => {
    const b = target(e);
    if (!b || b.contains(e.relatedTarget)) return;
    clearTimeout(timer);
    timer = setTimeout(restore, 90);
  });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    clearTimeout(timer);
    shown = false;
    muted = b;
    choose(b);
  });
}

// ------------------------------------------------------------ le largage

const CARD = { w: 540, h: 428 }; // la carte postale et ses boutons, à taille normale (voir style.css)

const boxIn = (el, base) => {
  const r = el.getBoundingClientRect();
  return r.width ? [r.left - base.left, r.top - base.top, r.right - base.left, r.bottom - base.top] : null;
};

// Où la carte postale va s'afficher, vu depuis le coin de la carte. Sur les petites fenêtres larges, elle rapetisse
// pour laisser voir l'endroit et ne pas recouvrir la toile.
function cardBox() {
  const base = view.map.getContainer().getBoundingClientRect();
  const { innerWidth: vw, innerHeight: vh } = window;
  let s = 1;
  let { w, h } = CARD;
  let right = base.width - 28;
  let bottom = base.height - 28;
  if (standing()) {
    w = Math.min(CARD.w, vw - 20);
    h = (w * 38) / 54 + 50;
    right = (vw + w) / 2 - base.left;
    bottom = vh - 10 - base.top;
  } else {
    const free = right - 16 - (boxIn($('#go'), base)?.[2] ?? 0);
    s = lying() ? Math.min(1, (vh - 20) / CARD.h) : Math.min(1, Math.max(0.68, free / CARD.w), (base.height * 0.62) / CARD.h);
    w *= s;
    h *= s;
    if (lying()) {
      right = 10 + w - base.left;
      bottom = vh - 10 - base.top;
    }
  }
  return { s, box: [right - w, bottom - h, right, bottom] };
}

// Où poser le point de chute à l'écran pour que ni la carte postale ni les boutons ne le cachent.
function landing() {
  const size = view.map.getSize();
  const base = view.map.getContainer().getBoundingClientRect();
  const { box } = cardBox();
  if (standing()) return [size.x / 2, Math.max(60, Math.min(size.y, box[1] - 14) / 2 + 12)];
  const blocks = [box, !small() && boxIn($('#go'), base), boxIn($('.zoom'), base)].filter(Boolean);
  const aim = lying() ? [(Math.max(0, box[2]) + size.x) / 2, size.y * 0.56] : [size.x * 0.4, size.y * 0.38];
  let best = [size.x / 2, 90];
  let score = -Infinity;
  for (let y = 50; y <= size.y - 50; y += 12) {
    for (let x = 50; x <= size.x - 50; x += 12) {
      let room = Math.min(x, y, size.x - x, size.y - y) - 30;
      for (const b of blocks) room = Math.min(room, Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - y, y - b[3], 0)) - 30);
      if (room < 0) continue;
      const v = Math.min(room, 130) - Math.hypot(x - aim[0], y - aim[1]) * 0.08;
      if (v > score) {
        score = v;
        best = [x, y];
      }
    }
  }
  return best;
}

const closeUp = d => (d.terrain === 1 ? -2.4 : small() ? -1.8 : -1.4);

async function drop() {
  if (busy) return;
  const res = zones.last;
  if (!res.total) {
    $('#go').animate([{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '4deg' }, { rotate: '0deg' }], 260);
    toast('Aucun endroit ne colle. Lâche une envie.');
    return;
  }
  busy = true;
  const go = $('#go');
  hideCard();
  if (small()) open(null);
  view.lift();
  view.show(zones.mask, res);
  water(false);

  const shape = view.flood.shape;
  const p = zones.pick((x, y) => view.contours.contains(shape, x, y));
  const desc = zones.describe(p.x, p.y);
  const spot = { x: p.x, y: p.y, n: ++counter, at: Date.now(), t: desc.terrain, name: title(desc), county: desc.county?.name || '' };
  const photo = snapshot(spot);
  try {
    if (calm()) {
      await view.flyTo(spot.x, spot.y, closeUp(desc), landing());
      water(true);
    } else {
      await view.frame(res.bbox);
      go.classList.add('is-winding');
      await view.closeIn(spot.x, spot.y, 900);
      const to = landing();
      const base = view.map.getContainer().getBoundingClientRect();
      const falling = fall(go, { x: base.left + to[0], y: base.top + to[1] }, 1800);
      go.classList.replace('is-winding', 'is-gone');
      $('.go__hub').textContent = 'Largué';
      await wait(200);
      water(true);
      await Promise.all([falling, view.flyTo(spot.x, spot.y, closeUp(desc), to, 1.55)]);
    }
    settle(spot, desc);
    remember(spot);
    await showCard(spot, desc, await photo);
  } finally {
    go.classList.remove('is-winding', 'is-gone');
    $('.go__hub').textContent = 'Larguer';
    busy = false;
  }
}

// La photo du recto, à la taille exacte où elle s'affiche (voir .photo dans style.css).
function snapshot({ x, y }) {
  const density = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  return aerial(zones, x, y, 516 * density, 290 * density, density);
}

function settle(spot, desc) {
  view.land(spot.x, spot.y, { label: title(desc), onClick: reopen });
}

function remember(spot) {
  spots = [spot, ...spots].slice(0, 40);
  store.set('counter', counter);
  store.set('carnet', spots);
  trail();
  $('#spots').textContent = `Points de chute (${spots.length})`;
  if (opened === 'spots') open('spots');
  ownHash = `#spot-${spot.x}-${spot.y}`;
  try {
    history.replaceState(null, '', ownHash);
  } catch {
    location.replace(ownHash);
  }
}

const trail = () => view.showTrail(spots.slice(1), s => revisit(s));

async function revisit(spot, animate = true) {
  if (busy) return;
  hideCard();
  if (small()) open(null);
  const desc = zones.describe(spot.x, spot.y);
  const photo = snapshot(spot);
  view.lift();
  water(true);
  await view.flyTo(spot.x, spot.y, closeUp(desc), landing(), animate ? 1 : 0);
  settle(spot, desc);
  await showCard(spot, desc, await photo);
}

// ------------------------------------------------------------ la carte postale

let turning = 0;

async function showCard(spot, desc, photo) {
  current = { spot, desc };
  const slot = $('#card');
  const card = postcard(spot, desc, photo);
  slot.replaceChildren(card);
  slot.insertAdjacentHTML(
    'beforeend',
    `<div class="tabs"><button type="button" data-act="turn">Retourner</button><button type="button" data-act="copy">Copier le lien</button>` +
      `<button type="button" data-act="zoom" class="wide">Voir de près</button><button type="button" data-act="again" class="thumb">Relarguer</button><button type="button" data-act="close">Fermer</button></div>`,
  );
  slot.hidden = false;
  document.body.classList.add('has-card');
  fitCard();
  card.addEventListener('click', () => turn());
  clearTimeout(turning);
  if (calm()) return turn(true);

  // elle sort du point de chute
  const at = view.screen(spot.x, spot.y);
  const base = view.map.getContainer().getBoundingClientRect();
  const r = slot.getBoundingClientRect();
  const dx = base.left + at.x - (r.left + r.width / 2);
  const dy = base.top + at.y - (r.top + r.height / 2);
  slot.animate(
    [{ translate: `${dx}px ${dy}px`, scale: 0.06, rotate: '-14deg' }, { translate: '0 0', scale: 1, rotate: '0deg' }],
    { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
  turning = setTimeout(() => turn(true), 2100);
}

function turn(back) {
  clearTimeout(turning);
  $('#card .turn')?.classList.toggle('is-back', back);
}

function hideCard() {
  clearTimeout(turning);
  $('#card').hidden = true;
  document.body.classList.remove('has-card');
}

function reopen() {
  if (busy) return;
  water(true);
  $('#card').hidden = false;
  document.body.classList.add('has-card');
}

function fitCard() {
  $('#card').style.setProperty('--s', cardBox().s.toFixed(3));
}

async function copyLink({ x, y }) {
  // Dans claude.ai, la page vit dans un cadre dont l'adresse ne mène nulle part : on donne celle de l'artefact.
  const framed = /claudeusercontent\.com$/.test(location.hostname);
  const url = `${framed ? document.documentElement.dataset.artifact : location.href.split('#')[0]}#spot-${x}-${y}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien copié.');
  } catch {
    toast(`Copie refusée par le navigateur. Le lien : ${url}`, 9000);
  }
}

const ACTS = {
  turn: () => turn(),
  copy: () => copyLink(current.spot),
  zoom: () => view.flyTo(current.spot.x, current.spot.y, 0, landing(), 0.9),
  again: () => drop(),
  close: hideCard,
};

// ------------------------------------------------------------ le reste

let toastTimer = 0;
function toast(msg, ms = 3000) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

// Ce qu'il y a sous le pointeur, dans le coin de la carte.
function here(e) {
  const el = $('#here');
  const x = e?.latlng.lng;
  const y = -e?.latlng.lat;
  if (!(x >= 0 && y >= 0 && x < zones.width && y < zones.height)) return void (el.hidden = true);
  const i = zones.indexAt(x, y);
  const names = [zones.poi, zones.area, zones.county].map(plane => zones.byId[plane[i]]?.name).filter(Boolean);
  el.textContent = [TERRAIN[zones.terrain[i]].label, ...new Set(names.slice(0, 2))].join(', ');
  el.hidden = false;
}

function hashSpot() {
  const m = /^#spot-(\d{1,4})-(\d{1,4})$/.exec(location.hash);
  return m && +m[1] < zones.width && +m[2] < zones.height ? { x: +m[1], y: +m[2] } : null;
}

async function visitHash(animate) {
  const s = hashSpot();
  if (!s || busy || location.hash === ownHash) return;
  const known = spots.find(k => k.x === s.x && k.y === s.y);
  await revisit(known || { ...s, at: Date.now() }, animate);
}

function listen() {
  $('#go').addEventListener('click', drop);
  $('#phrase').addEventListener('click', e => {
    const a = e.target.closest('[data-open]');
    if (!a) return;
    e.preventDefault();
    open(opened === a.dataset.open ? null : a.dataset.open);
  });
  $('#phrase').addEventListener('keydown', e => {
    if (e.key === ' ' && e.target.dataset.open) {
      e.preventDefault();
      e.target.click();
    }
  });
  $('#spots').addEventListener('click', () => open(opened === 'spots' ? null : 'spots'));
  $('#done').addEventListener('click', () => open(null));
  $('.plane').addEventListener('click', e => {
    if (e.target.id === 'reset') {
      state = clean(null);
      hideCard();
      refresh();
    } else if (e.target.id === 'forget') {
      spots = [];
      store.set('carnet', spots);
      trail();
      refresh();
    } else if (e.target.closest('[data-spot]')) revisit(spots[e.target.closest('[data-spot]').dataset.spot]);
  });
  previews($('#drawer'));
  $('#card').addEventListener('click', e => ACTS[e.target.closest('[data-act]')?.dataset.act]?.());
  $('#zoom-in').addEventListener('click', () => view.map.zoomIn(0.5));
  $('#zoom-out').addEventListener('click', () => view.map.zoomOut(0.5));
  $('#zoom-home').addEventListener('click', () => view.home(true));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || busy) return;
    if (document.body.classList.contains('has-card')) hideCard();
    else if (opened) open(null);
  });
  view.map.on('mousemove', here);
  view.map.on('mouseout', () => here(null));
  view.map.on('resize', () => {
    fitCard();
    fitPhrase();
  });
  document.fonts?.ready.then(fitPhrase);
  window.addEventListener('hashchange', () => visitHash(true));
}

async function boot() {
  $('#name').insertAdjacentHTML('afterbegin', canopy(30));
  $('#gores').innerHTML = `<svg viewBox="-100 -100 200 200" focusable="false">${gores()}</svg>`;
  try {
    zones = await loadZones('data/');
    view = new MapView($('#map'), zones);
    listen();
    refresh();
    trail();
    if (!small()) open('terrain');
    $('#go').disabled = false;
    document.body.classList.remove('is-loading');
    await visitHash(false);
  } catch (err) {
    console.error(err);
    $('#stat').textContent = `La carte n’a pas voulu s’ouvrir : ${err.message}`;
  }
}

const hot = window.claude?.hot;
const start = data => {
  if (data?.filters) state = clean(data.filters);
  hot?.snapshot?.(() => ({ filters: state }));
  boot();
};
if (hot?.ready) hot.ready(start);
else start(hot?.data);
