// La carte postale qui présente chaque spot tiré.
import { ICONS, TERRAINS, OPTIONS, POI_CATS, QUIPS, STAMP_FOR, STAMPS } from './catalog.js';
import { formatKm } from './zones.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TERRAIN_BY_ID = Object.fromEntries(TERRAINS.map(t => [t.id, t]));
const MONTHS = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];

// Noms trop longs pour les grosses lettres : on garde ce qu'on lirait sur une carte postale.
const SHORT = {
  'Mount Kalaga National Park': 'Mount Kalaga',
  'Richard Barebone State Park': 'Barebone Park',
  'Saint Attaway Islands': 'Saint Attaway',
  'Featherstone Islands': 'Featherstone',
  'Salton Memorial Island': 'Salton Memorial',
  'Little Hardin Island': 'Little Hardin',
  'Baie de Vice City': 'Vice City',
};

export function bigName(d) {
  let name = d.area?.name || d.county?.name || 'Leonida';
  if (SHORT[name]) name = SHORT[name];
  return name.replace(/ County$/, '');
}

// Coupe en deux lignes équilibrées quand c'est long.
function lines(name) {
  const words = name.toUpperCase().split(/\s+/);
  if (name.length <= 9 || words.length < 2) return [words.join(' ')];
  let best = null;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(' ');
    const b = words.slice(k).join(' ');
    const score = Math.max(a.length, b.length);
    if (!best || score < best.score) best = { a, b, score };
  }
  return [best.a, best.b];
}

const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];

function placeLine(d) {
  const area = d.area;
  const inVC = area && area.parent === 'vicecity';
  if (d.poi) {
    const where = area && area.name !== d.poi.name ? `, ${area.name}` : '';
    return esc(d.poi.name + where);
  }
  if (area) return esc(area.name + (inVC ? ', Vice City' : ''));
  return '<em>Lieu-dit sans nom</em>';
}

// Distance à Downtown Vice City, sauf si le repère le dit déjà.
function downtownLine(d) {
  if (d.toDowntown == null || d.landmark?.place.key === 'downtown') return '';
  const v = d.area?.key === 'downtown' ? 'tu es en plein dedans' : `${formatKm(d.toDowntown)} à vol d’oiseau`;
  return `<div><dt>Downtown</dt><dd>${v}</dd></div>`;
}

function tags(d) {
  const out = [];
  for (const o of OPTIONS) if (d.flags & o.bit) out.push({ icon: o.key, label: o.label });
  if (d.poi?.cat) {
    const c = POI_CATS.find(c => c.key === d.poi.cat);
    if (c) out.push({ icon: c.key, label: c.label });
  }
  return out;
}

const FRONT = `<svg class="pc__scene" viewBox="0 0 300 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="pc-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFF3E1"/><stop offset=".55" stop-color="#FFD9A8"/><stop offset="1" stop-color="#FF9E7A"/>
    </linearGradient>
  </defs>
  <rect width="300" height="220" fill="url(#pc-sky)"/>
  <circle cx="214" cy="150" r="46" fill="#FFC845"/>
  <path d="M0 158h300v62H0z" fill="#19A7B8"/>
  <path d="M0 158h300v5H0z" fill="#0F8C9C"/>
  <path d="M18 176c10-3 18 3 28 0M120 172c10-3 18 3 28 0M210 182c10-3 18 3 28 0M60 198c10-3 18 3 28 0M168 204c10-3 18 3 28 0" stroke="#8FDCC2" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <path d="M236 58c4-3 7-3 10 0M250 50c3-2 6-2 8 0M222 70c3-2 6-2 8 0" stroke="#0B2E35" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <g fill="#0B2E35">
    <path d="M30 222c-2-40 2-80 16-112l4 2c-12 32-15 70-13 110z"/>
    <path d="M48 110c-14-14-36-14-50-2 16-4 32-2 44 8zM48 110c4-20 22-30 40-26-16 2-28 12-34 28zM48 110c18-10 40-4 50 10-14-8-32-10-46-4zM48 110c-18 0-34 12-38 28 8-12 22-20 36-22zM48 110c-6-16-2-32 10-42-6 14-6 28-4 40z"/>
    <path d="M270 222c2-30-2-58-12-82l-4 2c9 24 12 50 10 80z"/>
    <path d="M256 140c10-11 28-11 40-1-13-3-26-1-36 6zM256 140c-3-16-17-23-31-20 12 2 22 9 27 22zM256 140c-14-8-31-3-39 8 11-6 25-8 36-3zM256 140c13 0 26 9 29 22-6-9-17-15-28-17z"/>
  </g>
</svg>`;

function postmark(date, n) {
  const d = `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  return `<svg class="pc__postmark" viewBox="0 0 120 120" aria-hidden="true">
    <defs><path id="pm-arc" d="M60 60m-41 0a41 41 0 1 1 82 0a41 41 0 1 1 -82 0"/></defs>
    <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <text font-size="11.5" letter-spacing="1.6"><textPath href="#pm-arc">LEONIDA · ${esc(d)} ·</textPath></text>
    <text x="60" y="56" text-anchor="middle" font-size="9.5" letter-spacing="1">SPOT</text>
    <text x="60" y="72" text-anchor="middle" font-size="15" font-weight="700">N°${String(n).padStart(4, '0')}</text>
  </svg>
  <svg class="pc__waves" viewBox="0 0 150 46" aria-hidden="true">
    <path d="M0 8c12-7 25 7 37 0s25 7 37 0 25 7 37 0 25 7 39 0M0 23c12-7 25 7 37 0s25 7 37 0 25 7 37 0 25 7 39 0M0 38c12-7 25 7 37 0s25 7 37 0 25 7 37 0 25 7 39 0" fill="none" stroke="currentColor" stroke-width="2.2"/>
  </svg>`;
}

// spot = { x, y, n, at } ; d = résultat de zones.describe() ; crop = URL d'image (ou null)
export function renderPostcard(spot, d, crop) {
  const t = TERRAIN_BY_ID[d.terrain] || { key: 'ocean', label: 'Quelque part' };
  const big = lines(bigName(d));
  const len = Math.max(...big.map(s => s.length));
  const seed = spot.x * 31 + spot.y * 17;
  const quip = pick(QUIPS[t.key] || QUIPS.ocean, seed);
  const stamp = STAMPS[STAMP_FOR[t.key] || 'palm'];
  const lm = d.landmark;
  const tg = tags(d);
  const bigHtml = big.map(esc).join('<br>');
  const cropStyle = crop ? ` style="--crop:url('${crop}')"` : '';

  return `<article class="pc" aria-labelledby="pc-title" data-terrain="${t.key}">
    <div class="pc__front">
      ${FRONT}
      <p class="pc__hello">Bons baisers de</p>
      <h2 class="pc__big" id="pc-title" style="--len:${len};--rows:${big.length}">
        <span class="pc__shade" aria-hidden="true">${bigHtml}</span>
        <span class="pc__fill"${cropStyle}>${bigHtml}</span>
      </h2>
      <p class="pc__kind"><span class="pc__kind-ico">${ICONS[t.key] || ''}</span>${esc(t.label)}</p>
    </div>
    <div class="pc__back">
      <div class="pc__stamp" aria-hidden="true">
        <div class="pc__stamp-art"><svg viewBox="0 0 60 70">${stamp}</svg><span>Leonida</span><b>75¢</b></div>
      </div>
      <div class="pc__mark" aria-hidden="true">${postmark(new Date(spot.at), spot.n)}</div>
      <p class="pc__quip">${esc(quip)}</p>
      <dl class="pc__lines">
        <div><dt>Lieu</dt><dd>${placeLine(d)}</dd></div>
        <div><dt>Comté</dt><dd>${d.county ? esc(d.county.name) : '<em>Eaux internationales</em>'}</dd></div>
        ${lm ? `<div><dt>Repère</dt><dd>${esc(lm.place.name)} à ${formatKm(lm.km)} ${esc(lm.dir)}</dd></div>` : ''}
        <div><dt>Case</dt><dd><b class="mono">${d.cell.row}${d.cell.col}</b> <span class="mono dim">X ${spot.x} · Y ${spot.y}</span></dd></div>
        ${downtownLine(d)}
      </dl>
      ${tg.length ? `<ul class="pc__tags">${tg.map(g => `<li>${ICONS[g.icon] || ''}${esc(g.label)}</li>`).join('')}</ul>` : ''}
    </div>
  </article>`;
}
