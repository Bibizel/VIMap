// La chute : la toile quitte le bouton, survole la carte en se balançant et rapetisse jusqu'au sol.
// Son ombre l'attend au point de chute ; plus la toile est basse, plus l'ombre se rapproche.

import { canopy } from './canopy.js';

const GROUND = 52; // taille de la toile une fois posée, la même que le repère sur la carte
const STEPS = 48;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export function fall(from, to, ms) {
  const r = from.getBoundingClientRect();
  const size = r.width;
  const x0 = r.left + size / 2;
  const y0 = r.top + size / 2;
  const dist = Math.hypot(to.x - x0, to.y - y0);
  const top = { x: mix(x0, to.x, 0.45), y: Math.min(y0, to.y) - Math.min(140, dist * 0.22) };

  const chute = [];
  const shade = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const go = ease(Math.min(1, t * 1.12)); // le trajet s'achève un peu avant la chute
    const low = t ** 1.35; // 0 : tout là-haut, 1 : au sol
    const sway = Math.sin(t * Math.PI * 3) * (1 - t);
    const x = (1 - go) ** 2 * x0 + 2 * go * (1 - go) * top.x + go ** 2 * to.x + sway * 26;
    const y = (1 - go) ** 2 * y0 + 2 * go * (1 - go) * top.y + go ** 2 * to.y + sway * 10;
    const s = Math.exp(mix(0, Math.log(GROUND / size), low));
    chute.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(240 * ease(t) + sway * 12).toFixed(1)}deg) scale(${s.toFixed(4)})` });
    const high = (1 - low) * 150;
    shade.push({ transform: `translate(${(x + high + 3).toFixed(1)}px, ${(y + high * 0.8 + 4).toFixed(1)}px) scale(${mix(1.5, 1, low).toFixed(3)})`, opacity: mix(0, 0.3, Math.min(1, t * 2.5)) });
  }

  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.innerHTML = `<i class="sky__shade" style="--d:${GROUND * 0.94}px"></i><i class="sky__chute" style="--d:${size}px">${canopy(size, { n: 16, line: 2, vent: 8 })}</i>`;
  document.body.append(sky);
  const timing = { duration: ms, fill: 'both', easing: 'linear' };
  sky.firstChild.animate(shade, timing);
  return sky.lastChild.animate(chute, timing).finished.finally(() => sky.remove());
}
