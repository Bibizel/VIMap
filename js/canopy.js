// La toile de parachute, vue du dessus. Elle sert de logo, de bouton, de repère sur la carte et de timbre.

const HOT = '#E23F68';
const INK = '#0A2540';

const at = (r, deg) => {
  const t = (deg * Math.PI) / 180;
  return `${(Math.cos(t) * r).toFixed(2)} ${(Math.sin(t) * r).toFixed(2)}`;
};

// n fuseaux alternés, coutures un peu courbes (la toile tourne), bord à peine festonné.
// Le dessin tient dans un cercle de rayon 100 centré sur l'origine.
export function gores({ n = 16, scallop = 0.035, curve = 0.14, line = 2 } = {}) {
  const R = 97 - line / 2;
  const step = 360 / n;
  const bulge = (R * (1 + scallop * 2)) / Math.cos((step / 2) * (Math.PI / 180));
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = -90 + i * step;
    const b = a + step;
    out +=
      `<path d="M0 0Q${at(R * 0.5, a + curve * step)} ${at(R, a)}Q${at(bulge, a + step / 2)} ${at(R, b)}Q${at(R * 0.5, b + curve * step)} 0 0Z"` +
      ` fill="${i % 2 ? '#fff' : HOT}" stroke="${INK}" stroke-width="${line}" stroke-linejoin="round"/>`;
  }
  return out;
}

// Une petite toile complète, avec sa cheminée au centre.
export function canopy(size, { n = 10, line = 5, vent = 13, ...rest } = {}) {
  return (
    `<svg class="canopy" width="${size}" height="${size}" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">` +
    `${gores({ n, line, ...rest })}<circle r="${vent}" fill="${INK}"/></svg>`
  );
}

// La même toile vue de côté, avec quelqu'un au bout. Un dôme de huit fuseaux visibles, projeté à plat.
// Les pieds touchent le bas de l'image, au milieu.
export function parachutist(width) {
  const rim = i => Math.PI * (i / 8);
  const seam = (a, k) => {
    const t = (Math.PI / 2) * k;
    return [80 - 74 * Math.cos(a) * Math.sin(t), 72 + 9 * Math.sin(a) * Math.sin(t) - 66 * Math.cos(t)];
  };
  const xy = p => p.map(v => v.toFixed(1)).join(' ');
  const ks = [0, 0.2, 0.4, 0.6, 0.8, 1];
  let dome = '';
  let lines = '';
  for (let i = 0; i <= 8; i++) {
    const a = rim(i);
    const foot = seam(a, 1);
    lines += `M${xy(foot)}L80 158`;
    if (i === 8) break;
    const b = rim(i + 1);
    const next = seam(b, 1);
    dome +=
      `<path d="M${ks.map(k => xy(seam(a, k))).join('L')}Q${xy([(foot[0] + next[0]) / 2, (foot[1] + next[1]) / 2 - 8])} ${xy(next)}L${ks.map(k => xy(seam(b, 1 - k))).join('L')}Z"` +
      ` fill="${i % 2 ? '#fff' : HOT}"/>`;
  }
  return (
    `<svg class="diver" width="${width}" viewBox="0 0 160 200" aria-hidden="true" focusable="false" stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${lines}" fill="none" stroke-width="1.5"/><g stroke-width="2.6">${dome}</g>` +
    `<path d="M80 172L69 156M80 172L91 156M80 168V182M80 182L74 197M80 182L87 196" fill="none" stroke-width="5.500"/><circle cx="80" cy="162" r="5" fill="${INK}" stroke="none"/></svg>`
  );
}
