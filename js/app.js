// VI Map : le tireur de spots de Leonida.
import { ICONS, TERRAINS, OPTIONS, POI_CATS, REGIONS, GROUPS, KIND_LABEL } from './catalog.js';
import { loadZones, DOMAINS, formatArea, KM2_PER_CELL } from './zones.js';
import { MapView } from './map.js';
import { renderPostcard, bigName } from './postcard.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = ms => new Promise(r => setTimeout(r, ms));
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCompact = () => matchMedia('(max-width: 899px)').matches;
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('vimap.' + k);
      return v ? JSON.parse(v) : d;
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

// Couleur de chaque milieu, reprise de la palette du poster.
const TONE = {
  city: '#EE6F8C', residential: '#FF9248', industrial: '#93A3A8', beach: '#FFC845', country: '#BCCB6E',
  forest: '#2F7D4F', wetland: '#7E9446', inland: '#2BB5D6', coast: '#8FDCC2', ocean: '#16708C',
};
const DARK_TONES = new Set(['forest', 'ocean', 'wetland']);
const DOMAIN_NOTE = {
  land: 'Rien de coché : toute la terre ferme.',
  water: 'Rien de coché : toutes les eaux.',
  any: 'Rien de coché : n’importe où, mer comprise.',
};
const DOMAIN_LABEL = { land: 'Sur terre', water: 'Dans l’eau', any: 'Peu importe' };
const SHARE_OF = { land: 'des terres', water: 'des eaux', any: 'de la carte' };

const DEFAULTS = { domain: 'land', terrains: [], places: [], cats: [], flags: 0, balance: true };

let zones, view;
let state = sanitize(store.get('filters', null));
let carnet = cleanCarnet(store.get('carnet', []));
let counter = Number(store.get('counter', 0)) || 0;
let ownHash = '';
let busy = false;
let current = null; // { spot, desc }
let cropURL = null;
let previewTimer = 0;
let previewMask = null;

function sanitize(s) {
  const out = { ...DEFAULTS, ...(s && typeof s === 'object' ? s : {}) };
  if (!(out.domain in DOMAINS)) out.domain = 'land';
  for (const k of ['terrains', 'places', 'cats']) if (!Array.isArray(out[k])) out[k] = [];
  out.flags |= 0;
  out.balance = out.balance !== false;
  return out;
}

function cleanCarnet(a) {
  if (!Array.isArray(a)) return [];
  return a.filter(s => s && Number.isInteger(s.x) && Number.isInteger(s.y)).slice(0, 40);
}

function expand(s) {
  const places = [];
  for (const k of s.places) {
    const r = REGIONS.find(r => r.key === k);
    if (r) places.push(...r.from);
    else places.push(k);
  }
  return { domain: s.domain, terrains: s.terrains, places, cats: s.cats, flags: s.flags, balance: s.balance };
}

// ------------------------------------------------------------ construction du panneau

function tagButton({ key, label, hint, icon, tone, wide }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tag' + (wide ? ' tag--wide' : '');
  b.dataset.key = key;
  b.setAttribute('aria-pressed', 'false');
  if (tone) b.style.setProperty('--tone', tone);
  b.innerHTML =
    `<span class="tag__hole" aria-hidden="true"></span>` +
    (icon ? `<span class="tag__ico" aria-hidden="true">${ICONS[icon] || ''}</span>` : '') +
    `<span class="tag__txt"><span class="tag__label">${esc(label)}</span>` +
    (wide && hint ? `<span class="tag__hint">${esc(hint)}</span>` : '') +
    `</span><span class="tag__num" aria-hidden="true"></span>`;
  if (hint && !wide) b.title = hint;
  b._label = label;
  return b;
}

function buildPanel() {
  const tw = $('#terrain-tags');
  for (const t of TERRAINS) {
    const b = tagButton({ key: String(t.id), label: t.label, hint: t.hint, icon: t.key, tone: TONE[t.key] });
    if (DARK_TONES.has(t.key)) b.style.setProperty('--on', 'var(--cream)');
    b.dataset.kind = 'terrain';
    b.dataset.domain = DOMAINS.land.includes(t.id) ? 'land' : 'water';
    tw.appendChild(b);
  }
  const rw = $('#region-tags');
  for (const r of REGIONS) {
    const b = tagButton({ key: r.key, label: r.name });
    b.dataset.kind = 'place';
    rw.appendChild(b);
  }
  const cw = $('#county-tags');
  for (const p of zones.places.filter(p => p.kind === 'county')) {
    const b = tagButton({ key: p.key, label: p.name.replace(/ County$/, '') });
    b.dataset.kind = 'place';
    b.title = p.name;
    cw.appendChild(b);
  }
  const pw = $('#poi-tags');
  for (const c of POI_CATS) {
    const names = zones.places.filter(p => p.cat === c.key).map(p => p.name);
    const b = tagButton({ key: c.key, label: c.label, icon: c.key, hint: names.join(' · ') });
    b.dataset.kind = 'cat';
    pw.appendChild(b);
  }
  const ow = $('#option-tags');
  for (const o of OPTIONS) {
    const b = tagButton({ key: o.key, label: o.label, hint: o.hint, icon: o.key, wide: true });
    b.dataset.kind = 'flag';
    b.dataset.bit = o.bit;
    ow.appendChild(b);
  }

  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('.tag');
    if (b) return toggle(b);
    const d = e.target.closest('[data-domain-pick]');
    if (d) return setDomain(d.dataset.domainPick);
    const rm = e.target.closest('[data-unpick]');
    if (rm) return unpick(rm.dataset.unpick);
  });
  $('#balance').addEventListener('change', e => {
    state.balance = e.target.checked;
    refresh();
  });
  $('#reset').addEventListener('click', () => {
    state = sanitize(null);
    refresh();
    toast('Filtres remis à zéro.');
  });

  // aperçu au survol : le voile montre ce que donnerait un clic
  const panel = $('#panel');
  panel.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('.tag');
    if (!b) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => preview(b), 90);
  });
  panel.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('.tag');
    if (!b || b.contains(e.relatedTarget)) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => view.paintVeil(zones.mask), 120);
  });

  setupSearch();
  $('#sheet-toggle').addEventListener('click', () => setSheet(!document.body.classList.contains('sheet-open')));
}

function toggledState(b, s = state) {
  const n = structuredClone(s);
  const key = b.dataset.key;
  const flip = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  switch (b.dataset.kind) {
    case 'terrain':
      n.terrains = flip(n.terrains, +key);
      break;
    case 'place':
      n.places = flip(n.places, key);
      break;
    case 'cat':
      n.cats = flip(n.cats, key);
      break;
    case 'flag':
      n.flags ^= +b.dataset.bit;
      break;
  }
  return n;
}

function toggle(b) {
  state = toggledState(b);
  refresh();
}

function preview(b) {
  if (!previewMask) previewMask = new Uint8Array(zones.N);
  zones.evaluate(expand(toggledState(b)), previewMask);
  view.paintVeil(previewMask);
}

function setDomain(d) {
  if (!(d in DOMAINS) || state.domain === d) return;
  state.domain = d;
  state.terrains = state.terrains.filter(t => DOMAINS[d].includes(t));
  refresh();
}

function unpick(key) {
  state.places = state.places.filter(k => k !== key);
  refresh();
}

// ------------------------------------------------------------ recherche de lieux

let searchItems = [];
let activeIndex = -1;

function searchPool() {
  const pool = [];
  for (const g of GROUPS) {
    for (const p of zones.places) {
      if (p.kind === 'county' || p.kind === 'city') continue;
      if (p.cells < 30 && p.kind !== 'water_in') continue;
      if (g.test(p)) pool.push({ p, group: g.label });
    }
  }
  const vc = zones.byKey.get('vicecity');
  pool.unshift({ p: vc, group: 'Vice City, quartiers & îles' });
  for (const p of zones.places.filter(p => p.kind === 'county')) pool.push({ p, group: 'Comtés' });
  return pool;
}

function setupSearch() {
  const input = $('#place-q');
  const list = $('#place-list');
  const pool = searchPool();
  for (const it of pool) it.f = fold(it.p.name);

  const render = () => {
    const q = fold(input.value.trim());
    let items;
    if (!q) items = pool;
    else {
      const words = q.split(/\s+/);
      items = pool
        .map(it => {
          const name = it.f;
          if (!words.every(w => name.includes(w))) return null;
          const tokens = name.split(/[\s'’-]+/);
          let score = name.startsWith(q) ? 0 : words.every(w => tokens.some(t => t.startsWith(w))) ? 1 : 2;
          return { ...it, score };
        })
        .filter(Boolean)
        .sort((a, b) => a.score - b.score || a.p.name.localeCompare(b.p.name))
        .slice(0, 14);
    }
    searchItems = items;
    activeIndex = q && items.length ? 0 : -1;
    let html = '';
    let group = null;
    items.forEach((it, i) => {
      if (!q && it.group !== group) {
        group = it.group;
        html += `<li class="opt-group" role="presentation">${esc(group)}</li>`;
      }
      const n = zones.countFor([it.p.key]);
      const chosen = state.places.includes(it.p.key);
      html +=
        `<li role="option" id="opt-${i}" data-i="${i}" class="opt${n ? '' : ' is-empty'}${chosen ? ' is-chosen' : ''}${i === activeIndex ? ' is-active' : ''}" aria-selected="${i === activeIndex}">` +
        `<span class="opt__name">${esc(it.p.name)}</span>` +
        `<span class="opt__meta">${esc(q ? it.group : KIND_LABEL[it.p.kind] || '')}${!q && it.p.parent === 'vicecity' ? ' · Vice City' : ''}</span>` +
        `<span class="opt__num">${n ? formatArea(n * KM2_PER_CELL) : 'rien ici'}</span></li>`;
    });
    if (!items.length) html = `<li class="opt-none">Aucun lieu de Leonida ne s’appelle comme ça. Pas encore.</li>`;
    list.innerHTML = html;
    input.setAttribute('aria-activedescendant', activeIndex >= 0 ? `opt-${activeIndex}` : '');
  };
  const open = () => {
    render();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  };
  const choose = i => {
    const it = searchItems[i];
    if (!it) return;
    if (!state.places.includes(it.p.key)) state.places = [...state.places, it.p.key];
    input.value = '';
    close();
    refresh();
    toast(`${it.p.name} ajouté à la zone de tirage.`);
  };
  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) open();
      const n = searchItems.length;
      if (!n) return;
      activeIndex = (activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      $$('.opt', list).forEach(li => {
        const on = +li.dataset.i === activeIndex;
        li.classList.toggle('is-active', on);
        li.setAttribute('aria-selected', String(on));
        if (on) li.scrollIntoView({ block: 'nearest' });
      });
      input.setAttribute('aria-activedescendant', `opt-${activeIndex}`);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0) choose(activeIndex);
    } else if (e.key === 'Escape') {
      close();
    }
  });
  list.addEventListener('pointerdown', e => {
    const li = e.target.closest('.opt');
    if (!li) return;
    e.preventDefault();
    choose(+li.dataset.i);
  });
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.search')) close();
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
}

// ------------------------------------------------------------ calcul et affichage des comptes

function refresh() {
  const res = zones.evaluate(expand(state));
  view.paintVeil(zones.mask);
  view.setSeaVeiled(res.tElig[1] < zones.meta.terrainCounts[1] * 0.5);
  store.set('filters', state);

  $$('[data-domain-pick]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.domainPick === state.domain)));
  const picked = state.terrains.filter(t => DOMAINS[state.domain].includes(t));
  $('#terrain-note').textContent =
    picked.length === 0
      ? DOMAIN_NOTE[state.domain]
      : picked.length === 1
        ? `Un seul milieu coché\u00a0: ${TERRAINS.find(t => t.id === picked[0]).label.toLowerCase()}.`
        : state.balance
          ? 'Chaque milieu coché a la même chance de sortir.'
          : 'Tirage au prorata de la surface.';
  $('#balance').checked = state.balance;
  $('#balance-row').classList.toggle('is-off', picked.length < 2);

  for (const b of $$('.tag')) {
    const kind = b.dataset.kind;
    const key = b.dataset.key;
    let on = false;
    let n = 0;
    if (kind === 'terrain') {
      const t = +key;
      const visible = state.domain === 'any' || b.dataset.domain === state.domain;
      b.hidden = !visible;
      on = state.terrains.includes(t);
      n = res.tAll[t];
    } else if (kind === 'place') {
      on = state.places.includes(key);
      const r = REGIONS.find(r => r.key === key);
      n = zones.countFor(r ? r.from : [key]);
    } else if (kind === 'cat') {
      on = state.cats.includes(key);
      n = res.catCount[zones.catKeys.indexOf(key)] || 0;
    } else if (kind === 'flag') {
      const bit = +b.dataset.bit;
      on = (state.flags & bit) !== 0;
      n = on ? res.total : res.flagCount[31 - Math.clz32(bit)];
    }
    const area = formatArea(n * KM2_PER_CELL);
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('is-empty', n === 0);
    $('.tag__num', b).textContent = n ? area : '—';
    b.setAttribute('aria-label', `${b._label}, ${n ? area + ' possibles' : 'aucune case possible'}`);
  }

  // lieux choisis via la recherche (les régions et comtés ont leurs étiquettes)
  const chipKeys = new Set([...REGIONS.map(r => r.key), ...zones.places.filter(p => p.kind === 'county').map(p => p.key)]);
  const chosen = state.places.filter(k => !chipKeys.has(k));
  $('#picked').innerHTML = chosen
    .map(k => {
      const p = zones.byKey.get(k);
      if (!p) return '';
      return `<button type="button" class="sticker" data-unpick="${esc(k)}" aria-label="Retirer ${esc(p.name)}">${esc(p.name)}<span aria-hidden="true">${ICONS.close}</span></button>`;
    })
    .join('');
  $('#where-note').textContent = state.places.length
    ? `${state.places.length} lieu${state.places.length > 1 ? 'x' : ''} cumulé${state.places.length > 1 ? 's' : ''} : le spot tombera dans l’un d’eux.`
    : 'Rien de choisi : partout à Leonida.';

  // enseigne du bas
  const empty = res.total === 0;
  $('#stat-area').textContent = empty ? 'Plus de place' : `≈ ${formatArea(res.km2)}`;
  $('#stat-share').textContent = empty
    ? 'Aucune case ne colle à tous ces filtres. Lâche un peu de lest.'
    : `soit ${pct(res.share)} ${SHARE_OF[res.domain]}, ${res.total.toLocaleString('fr-FR')} cases de 16 m`;
  $('#vacancy').classList.toggle('is-full', empty);
  $('#draw').disabled = empty || busy;
  $('#sheet-summary').textContent = summary(res);
}

function pct(x) {
  const v = x * 100;
  if (v >= 99.95) return '100 %';
  if (v < 0.1) return 'moins de 0,1 %';
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 1 : 0 })} %`;
}

function summary(res) {
  const parts = [DOMAIN_LABEL[state.domain]];
  if (state.terrains.length) parts.push(state.terrains.map(t => TERRAINS.find(x => x.id === t)?.label).join(', '));
  if (state.places.length) {
    const names = state.places.map(k => REGIONS.find(r => r.key === k)?.name || zones.byKey.get(k)?.name || k);
    parts.push(names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', '));
  }
  const extra = state.cats.length + OPTIONS.filter(o => state.flags & o.bit).length;
  if (extra) parts.push(`${extra} condition${extra > 1 ? 's' : ''}`);
  return `${parts.join(' · ')} — ${res.total ? formatArea(res.km2) : 'rien'}`;
}

// ------------------------------------------------------------ le tirage

// Où poser le spot à l'écran pour que la carte postale ne le cache pas.
// Sur ordinateur, la carte postale fait 660 px de large ; sur une petite carte, elle rapetisse
// pour laisser au moins 30 % de la hauteur et 40 px de large à l'épingle.
const CARD_W = 660;
let cardNatH = 400; // hauteur de la carte postale et de ses boutons avant réduction, mesurée à chaque tirage
const cardScale = (size, natH = cardNatH) => Math.min(1, (size.x - 40) / CARD_W, (size.y * 0.7) / natH);

function fitCard() {
  const slot = $('#card');
  if (slot.hidden || isCompact()) {
    slot.style.removeProperty('--s');
    return;
  }
  cardNatH = slot.offsetHeight || cardNatH;
  slot.style.setProperty('--s', cardScale(view.map.getSize()).toFixed(3));
}

// Où poser l'épingle à l'écran pour que ni la carte postale, ni le carnet, ni le zoom ne la cachent.
function spotScreenAnchor() {
  const size = view.map.getSize();
  if (isCompact()) {
    const top = view.map.getContainer().getBoundingClientRect().top;
    const cardTop = window.innerHeight * 0.42; // la carte postale occupe au plus 58 % du bas
    return [size.x / 2, Math.max(70, (cardTop - top) / 2 + 20)];
  }
  const box = view.map.getContainer().getBoundingClientRect();
  const rel = el => {
    const r = el?.getBoundingClientRect();
    return r && r.width ? [r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top] : null;
  };
  // La carte postale arrive après le vol : on réserve sa place, en bas à gauche.
  const s = cardScale(size);
  const ch = cardNatH * s;
  const obstacles = [[20, size.y - 20 - ch, 20 + CARD_W * s, size.y - 20], rel($('#carnet-btn')), rel($('.zoombox'))].filter(Boolean);
  const aim = [size.x * 0.62, size.y * 0.42];
  let best = [size.x / 2, Math.max(72, (size.y - 20 - ch) / 2 + 30)]; // au pire : au-dessus de la carte postale
  let bestScore = -Infinity;
  for (let y = 72; y <= size.y - 14; y += 12) {
    for (let x = 30; x <= size.x - 30; x += 12) {
      const pin = [x - 26, y - 68, x + 26, y + 10]; // l'épingle, ses ondes et un peu d'air
      let room = Math.min(pin[0], pin[1], size.x - pin[2], size.y - pin[3]);
      for (const o of obstacles) {
        const dx = Math.max(o[0] - pin[2], pin[0] - o[2], 0);
        const dy = Math.max(o[1] - pin[3], pin[1] - o[3], 0);
        room = Math.min(room, dx || dy ? Math.hypot(dx, dy) : -1);
      }
      if (room < 0) continue;
      const score = Math.min(room, 120) - Math.hypot(x - aim[0], y - aim[1]) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
  }
  return best;
}

async function draw() {
  if (busy) return;
  const res = zones.last;
  if (!res || !res.total) {
    toast('Aucun spot possible avec ces filtres.');
    return;
  }
  busy = true;
  document.body.classList.add('is-drawing');
  $('#draw').disabled = true;
  hideCard();
  if (isCompact()) setSheet(false);

  const final = zones.pick();
  const desc = zones.describe(final.x, final.y);
  const spot = record(final, desc);
  const cropping = view.crop(spot.x, spot.y, 720, 400, 3).catch(() => null);

  try {
    if (motionOK()) {
      await view.frame(res.bbox, isCompact() ? [30, 30] : [60, 60], 0.6);
      const n = 9;
      for (let k = 0; k < n; k++) {
        const p = zones.teaser();
        if (p) view.blip(p.x, p.y);
        await wait(60 + k * 14);
      }
      view.blip(final.x, final.y, true);
      await wait(260);
      view.clearBlips();
    }
    const zoom = desc.terrain === 1 ? -2.5 : -1.5;
    await view.flyTo(spot.x, spot.y, zoom, spotScreenAnchor(), motionOK() ? 1.15 : 0);
    view.drop(spot.x, spot.y, { onClick: () => openCard(), label: bigName(desc) });
    view.markCell(desc.cell);
    await showCard(spot, desc, await cropping);
  } finally {
    busy = false;
    document.body.classList.remove('is-drawing');
    $('#draw').disabled = !zones.last?.total;
  }
}

function record(p, desc) {
  counter += 1;
  store.set('counter', counter);
  const spot = { x: p.x, y: p.y, n: counter, at: Date.now(), t: desc.terrain, name: bigName(desc), county: desc.county?.name || '' };
  carnet = [spot, ...carnet].slice(0, 40);
  store.set('carnet', carnet);
  renderCarnet();
  setHash(spot);
  return spot;
}

function setHash(spot) {
  const h = `#spot-${spot.x}-${spot.y}`;
  ownHash = h;
  try {
    history.replaceState(null, '', h);
  } catch {
    try {
      location.replace(h);
    } catch {
      /* certains cadres interdisent de toucher à l'adresse */
    }
  }
}

function shareURL(spot) {
  return `${location.href.split('#')[0]}#spot-${spot.x}-${spot.y}`;
}

// ------------------------------------------------------------ carte postale

async function showCard(spot, desc, crop) {
  if (cropURL && cropURL !== crop) URL.revokeObjectURL(cropURL);
  cropURL = crop;
  current = { spot, desc };
  const slot = $('#card');
  slot.innerHTML =
    renderPostcard(spot, desc, crop) +
    `<div class="pc-actions">
      <button type="button" class="btn" data-act="copy">${ICONS.link}<span>Copier le lien</span></button>
      <button type="button" class="btn" data-act="zoom">${ICONS.zoom}<span>Zoomer</span></button>
      <button type="button" class="btn btn--sun" data-act="again">${ICONS.dice}<span>Encore !</span></button>
    </div>
    <button type="button" class="pc-close" data-act="close" aria-label="Fermer la carte postale">${ICONS.close}</button>`;
  slot.hidden = false;
  slot.classList.remove('is-in');
  void slot.offsetWidth;
  slot.classList.add('is-in');
  document.body.classList.add('has-card');
  fitCard();
}

function hideCard() {
  const slot = $('#card');
  slot.classList.remove('is-in');
  slot.hidden = true;
  document.body.classList.remove('has-card');
}

function openCard() {
  if (current) showCard(current.spot, current.desc, cropURL);
}

async function showSpot(spot, { animate = true } = {}) {
  const desc = zones.describe(spot.x, spot.y);
  hideCard();
  const crop = view.crop(spot.x, spot.y, 720, 400, 3).catch(() => null);
  await view.flyTo(spot.x, spot.y, desc.terrain === 1 ? -2.5 : -1.5, spotScreenAnchor(), animate && motionOK() ? 1 : 0);
  view.drop(spot.x, spot.y, { onClick: () => openCard(), label: bigName(desc) });
  view.markCell(desc.cell);
  await showCard(spot, desc, await crop);
}

async function cardAction(act) {
  if (!current) return;
  const { spot } = current;
  if (act === 'close') hideCard();
  else if (act === 'again') draw();
  else if (act === 'zoom') view.flyTo(spot.x, spot.y, 0, spotScreenAnchor(), motionOK() ? 0.9 : 0);
  else if (act === 'copy') {
    const url = shareURL(spot);
    try {
      await navigator.clipboard.writeText(url);
      toast('Lien copié. Envoie-le à ta bande.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
      toast(ok ? 'Lien copié.' : `Copie bloquée par le navigateur : ${url}`);
    }
  }
}

// ------------------------------------------------------------ carnet de route

function renderCarnet() {
  $('#carnet-count').textContent = carnet.length;
  const list = $('#carnet-list');
  if (!carnet.length) {
    list.innerHTML = `<li class="carnet__empty">Aucun spot pour l’instant. Le carnet se remplit à chaque tirage.</li>`;
  } else {
    const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    list.innerHTML = carnet
      .map((s, i) => {
        const t = TERRAINS.find(t => t.id === s.t);
        return `<li><button type="button" class="carnet__item" data-i="${i}" style="--tone:${TONE[t?.key] || '#FFF3E1'}">
          <span class="carnet__ico" aria-hidden="true">${ICONS[t?.key] || ICONS.ocean}</span>
          <span class="carnet__name">${esc(s.name)}<small>${esc(t?.label || '')}${s.county ? '\u00a0· ' + esc(s.county) : ''}</small></span>
          <span class="carnet__meta">N°${String(s.n).padStart(4, '0')}<small>${esc(fmt.format(new Date(s.at)))}</small></span>
        </button></li>`;
      })
      .join('');
  }
  if (view) view.showTrail(carnet.slice(1), s => showSpot(s));
}

function setCarnet(open) {
  const el = $('#carnet');
  el.hidden = !open;
  $('#carnet-btn').setAttribute('aria-expanded', String(open));
  if (open) $('.carnet__close', el).focus();
}

// ------------------------------------------------------------ divers

let toastTimer = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3200);
}

function setSheet(open) {
  document.body.classList.toggle('sheet-open', open);
  $('#sheet-toggle').setAttribute('aria-expanded', String(open));
}

function readout(x, y) {
  const el = $('#readout');
  if (x == null || x < 0 || y < 0 || x >= zones.width || y >= zones.height) {
    el.innerHTML = `<span class="dim">${isCompact() ? 'Touche la carte pour lire le terrain.' : 'Survole la carte pour lire le terrain.'}</span>`;
    return;
  }
  const i = zones.indexAt(x, y);
  const t = TERRAINS.find(t => t.id === zones.terrain[i]);
  const area = zones.byId[zones.area[i]];
  const poi = zones.byId[zones.poi[i]];
  const county = zones.byId[zones.county[i]];
  const pc = posterCellOf(x, y);
  const bits = [poi?.name, area?.name, county?.name].filter(Boolean);
  el.innerHTML =
    `<b class="mono">${pc}</b>` +
    (t ? `<span class="readout__t" style="--tone:${TONE[t.key]}">${esc(t.label)}</span>` : '') +
    `<span class="readout__where">${esc(bits.join(' · ') || 'Lieu-dit sans nom')}</span>`;
}

function posterCellOf(x, y) {
  const { colLines, rowLines } = zones.meta.poster;
  let col = 1;
  for (const v of colLines) if (x >= v) col++;
  let row = 0;
  for (const v of rowLines) if (y >= v) row++;
  return String.fromCharCode(65 + row) + col;
}

function parseHash() {
  const m = /^#spot-(\d{1,4})-(\d{1,4})$/.exec(location.hash);
  if (!m) return null;
  const x = +m[1];
  const y = +m[2];
  if (x >= zones.width || y >= zones.height) return null;
  return { x, y };
}

// ------------------------------------------------------------ démarrage

async function boot() {
  const status = $('#boot');
  try {
    if (!window.L) throw new Error('Leaflet n’a pas pu être chargé.');
    zones = await loadZones('data/');
    view = new MapView($('#map'), zones);
    view.attachRulers($('#ruler-x'), $('#ruler-y'));
    buildPanel();
    refresh();
    renderCarnet();
    readout(null);

    $('#draw').addEventListener('click', draw);
    $('#card').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (b) cardAction(b.dataset.act);
    });
    $('#zoom-in').addEventListener('click', () => view.map.zoomIn(0.5));
    $('#zoom-out').addEventListener('click', () => view.map.zoomOut(0.5));
    $('#zoom-home').addEventListener('click', () => view.home(true));
    $('#carnet-btn').addEventListener('click', () => setCarnet($('#carnet').hidden));
    $('#carnet').addEventListener('click', e => {
      if (e.target.closest('.carnet__close')) return setCarnet(false);
      if (e.target.closest('.carnet__clear')) {
        carnet = [];
        store.set('carnet', carnet);
        renderCarnet();
        return toast('Carnet vidé.');
      }
      const it = e.target.closest('.carnet__item');
      if (it) {
        setCarnet(false);
        showSpot(carnet[+it.dataset.i]);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!$('#carnet').hidden) setCarnet(false);
        else if (document.body.classList.contains('has-card')) hideCard();
      }
    });

    let raf = 0;
    view.map.on('mousemove', e => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => readout(e.latlng.lng, -e.latlng.lat));
    });
    view.map.on('mouseout', () => readout(null));
    view.map.on('click', e => readout(e.latlng.lng, -e.latlng.lat));
    view.map.on('resize', fitCard);

    status.hidden = true;
    document.body.classList.add('is-ready');

    const openShared = async animate => {
      const shared = parseHash();
      if (!shared || busy || location.hash === ownHash) return;
      if (current && current.spot.x === shared.x && current.spot.y === shared.y) return;
      await showSpot({ ...shared, n: counter || 1, at: Date.now() }, { animate });
    };
    window.addEventListener('hashchange', () => openShared(true));
    await openShared(false);
  } catch (err) {
    console.error(err);
    status.hidden = false;
    status.classList.add('is-error');
    $('.boot__msg', status).textContent = `La carte n’a pas voulu s’ouvrir : ${err.message}`;
  }
}

const hot = window.claude?.hot;
const start = data => {
  if (data && data.filters) state = sanitize(data.filters);
  hot?.snapshot?.(() => ({ filters: state }));
  boot();
};
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
