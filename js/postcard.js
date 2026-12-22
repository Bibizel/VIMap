// La carte postale du point de chute : la vue d'avion devant, le mot et l'adresse derrière.

import { NOTES, before, glue, of } from './words.js';
import { formatKm } from './zones.js';
import { canopy, parachutist } from './canopy.js';
import { SPOT } from './aerial.js';

const esc = s => String(s).replace(/'/g, '’').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const MONTHS = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
const longDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// Le nom qu'on retient d'un point : l'adresse précise s'il y en a une, sinon le coin, sinon le comté.
export const title = d => (d.poi || d.area || d.county)?.name || 'Leonida';

function whereabouts(d) {
  const place = d.poi || d.area;
  const at = place ? ` ${glue(before(place), place.name)}` : '';
  const m = d.landmark;
  if (!m) return `Me voilà${at}.`;
  const near = m.km < 0.15 ? `juste à côté ${of(m.place)}` : `à ${formatKm(m.km)} ${m.dir} ${of(m.place)}`;
  return `Me voilà${at}${at ? ',' : ''} ${near}.`;
}

function address(d) {
  const lines = [];
  if (d.poi) lines.push(d.poi.name);
  if (d.area && d.area.name !== d.poi?.name) lines.push(d.area.name);
  if (!lines.length) lines.push('Lieu-dit sans nom');
  if (d.area?.parent === 'vicecity') lines.push('Vice City');
  else if (d.county && !lines.includes(d.county.name)) lines.push(d.county.name);
  lines.push('Leonida');
  return lines.map(l => `<li>${esc(l)}</li>`).join('');
}

const postmark = date => `<svg class="postmark" viewBox="0 0 152 92" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
  <circle cx="46" cy="46" r="42"/><circle cx="46" cy="46" r="26"/>
  <path d="M88 30q10-6 21 0t21 0 21 0M89 42q10-6 21 0t21 0 21 0M89 54q10-6 21 0t21 0 21 0M88 66q10-6 21 0t21 0 21 0"/>
  <path id="pm-top" d="M14 46a32 32 0 0 1 64 0" stroke="none"/><path id="pm-low" d="M9.5 46a36.5 36.5 0 0 0 73 0" stroke="none"/>
  <g fill="currentColor" stroke="none" font-size="10" text-anchor="middle">
    <text letter-spacing="1"><textPath href="#pm-top" startOffset="50%">VICE CITY</textPath></text>
    <text letter-spacing="1"><textPath href="#pm-low" startOffset="50%">PAR AVION</textPath></text>
    <text x="46" y="44" font-size="11">${date.getDate()} ${MONTHS[date.getMonth()]}</text><text x="46" y="56" font-size="11">${date.getFullYear()}</text>
  </g></svg>`;

// spot = { x, y, n, at }, sans n si le point vient d'un lien ; d = zones.describe() ; photo = le canvas d'aerial()
export function postcard(spot, d, photo) {
  const name = title(d);
  const notes = NOTES[d.terrain] || NOTES[1];
  const note = notes[(spot.x * 31 + spot.y * 17) % notes.length];
  const date = new Date(spot.at);
  const log = spot.n ? `Largage n°&nbsp;${spot.n}, le ${longDate.format(date)}.` : 'Quelqu’un d’autre est tombé là.';

  const el = document.createElement('div');
  el.className = 'turn';
  el.innerHTML = `
    <figure class="face front">
      <div class="photo"><span class="photo__spot" style="left:${SPOT.x * 100}%;top:${SPOT.y * 100}%">${parachutist(118)}</span></div>
      <figcaption><span class="front__series">En avion au-dessus de…</span><b class="front__name" style="--n:${name.length}">${esc(name)}</b><span class="front__no">${spot.n ?? ''}</span></figcaption>
    </figure>
    <div class="face back">
      <div class="note"><p>${esc(whereabouts(d))}</p><p>${esc(note)}</p><p class="note__small">${log}<br>Case ${d.cell.row}${d.cell.col} du poster.</p></div>
      <div class="to"><div class="stamp" aria-hidden="true">${canopy(56, { n: 12, line: 4, vent: 10 })}<span>Leonida</span><span>75¢</span></div>${postmark(date)}<ol>${address(d)}</ol></div>
    </div>`;
  photo.className = 'photo__image';
  el.querySelector('.photo').prepend(photo);
  return el;
}
