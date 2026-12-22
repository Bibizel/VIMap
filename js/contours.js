// Des cases aux contours. La grille dit quelles cases sont tirables ; ici on en fait des formes lisses :
//   1. les cases débordent un peu par-dessus la côte, chacune de son côté (terre ou eau) ;
//   2. un flou léger, puis une ligne de niveau à mi-hauteur : fini les marches d'escalier ;
//   3. au dessin (map.js), le trait de côte exact recoupe le tout ;
//   4. un mot du poster à cheval sur la limite est allumé ou éteint en entier.

import { isWater } from './zones.js';

const HALO = 4; // cases de débordement par-dessus la côte, et marge autour de la carte
const LEVEL = 364.5; // la moitié de 3^6, jamais atteinte pile par une somme d'entiers

// Pour chaque case à moins de HALO de l'autre rive : la case la plus proche de cette rive.
function halo(zones, wantWater) {
  const { W, H, N, terrain } = zones;
  const from = new Int32Array(N).fill(-1);
  let front = [];
  for (let i = 0; i < N; i++) {
    const t = terrain[i];
    if (t && isWater(t) === wantWater) from[i] = i;
  }
  const cells = [];
  const push = (i, j, next) => {
    if (from[j] < 0) {
      from[j] = from[i];
      cells.push(j);
      next.push(j);
    }
  };
  const spread = (i, next) => {
    const x = i % W;
    if (x > 0) push(i, i - 1, next);
    if (x < W - 1) push(i, i + 1, next);
    if (i >= W) push(i, i - W, next);
    if (i < N - W) push(i, i + W, next);
  };
  for (let i = 0; i < N; i++) if (from[i] === i) spread(i, front);
  for (let k = 1; k < HALO; k++) {
    const next = [];
    for (const i of front) spread(i, next);
    front = next;
  }
  const src = new Int32Array(cells.length);
  for (let k = 0; k < cells.length; k++) src[k] = from[cells[k]];
  return { cells: Int32Array.from(cells), src, H };
}

function loops(rings) {
  const path = new Path2D();
  for (const r of rings) {
    path.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) path.lineTo(r[i], r[i + 1]);
    path.closePath();
  }
  return path;
}

export class Contours {
  constructor(zones) {
    this.zones = zones;
    this.w = zones.W + 2 * HALO;
    this.h = zones.H + 2 * HALO;
    this.a = new Uint16Array(this.w * this.h);
    this.b = new Uint16Array(this.w * this.h);
    this.seen = new Uint8Array(this.w * this.h);
    this.halos = [halo(zones, false), halo(zones, true)];

    this.coast = loops(zones.coast);
    this.names = zones.names.map(rings => {
      const cells = new Set();
      for (const r of rings) for (let i = 0; i < r.length; i += 2) cells.add(zones.indexAt(r[i], r[i + 1]));
      return { path: loops(rings), cells: [...cells] };
    });
    this.probe = document.createElement('canvas').getContext('2d');
  }

  // Les formes d'un masque : { land, water, lit, dim }, chacune un Path2D en pixels du poster, ou null ; et leur cadre.
  trace(mask, res) {
    const land = res.total > res.wet ? this.side(mask, res.cells, false) : null;
    const water = res.wet ? this.side(mask, res.cells, true) : null;
    return { land, water, box: res.bbox, ...this.words(mask) };
  }

  // Les mots coupés par la limite : `lit` s'ils sont surtout dans la zone, `dim` sinon.
  words(mask) {
    let lit = null;
    let dim = null;
    for (const { path, cells } of this.names) {
      let n = 0;
      for (const i of cells) n += mask[i];
      if (n === 0 || n === cells.length) continue;
      if (n * 2 >= cells.length) (lit ||= new Path2D()).addPath(path);
      else (dim ||= new Path2D()).addPath(path);
    }
    return { lit, dim };
  }

  // Le point est-il dans la zone telle qu'elle est dessinée, et du bon côté de la côte ?
  contains(shape, x, y) {
    const dry = this.probe.isPointInPath(this.coast, x, y, 'evenodd');
    const path = dry ? shape.land : shape.water;
    return !!path && this.probe.isPointInPath(path, x, y, 'evenodd');
  }

  side(mask, cells, wantWater) {
    const { W, H, terrain } = this.zones;
    const { w, h, a, b } = this;
    const P = HALO;
    a.fill(0);
    const [cx0, cy0, cx1, cy1] = cells;
    for (let y = cy0; y <= cy1; y++) {
      for (let i = y * W + cx0, o = (y + P) * w + P + cx0, e = i + cx1 - cx0; i <= e; i++, o++) {
        if (mask[i] && isWater(terrain[i]) === wantWater) a[o] = 1;
      }
    }
    const { cells: hc, src } = this.halos[wantWater ? 1 : 0];
    for (let k = 0; k < hc.length; k++) {
      if (mask[src[k]]) {
        const i = hc[k];
        const x = i % W;
        a[((i - x) / W + P) * w + P + x] = 1;
      }
    }
    // au bord de la carte, la forme file au-delà : le dessin la recoupe au ras du poster
    for (let y = P; y < h - P; y++) {
      const r = y * w;
      a.fill(a[r + P], r + 1, r + P);
      a.fill(a[r + w - P - 1], r + w - P, r + w - 1);
    }
    for (let k = 1; k < P; k++) {
      a.copyWithin(k * w, P * w, (P + 1) * w);
      a.copyWithin((h - 1 - k) * w, (h - P - 1) * w, (h - P) * w);
    }

    const x0 = Math.max(1, cx0 - 4);
    const x1 = Math.min(w - 2, cx1 + 2 * P + 4);
    const y0 = Math.max(1, cy0 - 4);
    const y1 = Math.min(h - 2, cy1 + 2 * P + 4);
    this.blur(a, b, x0, y0, x1, y1);
    return this.follow(a, x0 - 1, y0 - 1, x1, y1);
  }

  // Trois passages d'une moyenne à trois cases, dans les deux sens (sans diviser : le maximum est 3^6).
  blur(a, b, x0, y0, x1, y1) {
    const w = this.w;
    for (let pass = 0; pass < 3; pass++) {
      for (let y = y0; y <= y1; y++) {
        const r = y * w;
        for (let i = r + x0, e = r + x1; i <= e; i++) b[i] = a[i - 1] + a[i] + a[i + 1];
      }
      for (let y = y0; y <= y1; y++) {
        const r = y * w;
        const up = y > y0 ? -w : 0;
        const dn = y < y1 ? w : 0;
        for (let i = r + x0, e = r + x1; i <= e; i++) a[i] = b[i + up] + b[i] + b[i + dn];
      }
    }
    // une bordure vide, pour que chaque contour se referme
    for (let x = x0 - 1; x <= x1 + 1; x++) a[(y0 - 1) * w + x] = a[(y1 + 1) * w + x] = 0;
    for (let y = y0 - 1; y <= y1 + 1; y++) a[y * w + x0 - 1] = a[y * w + x1 + 1] = 0;
  }

  // Suit la ligne de niveau de proche en proche, l'intérieur toujours à main droite.
  follow(f, x0, y0, x1, y1) {
    const { w, seen } = this;
    const cell = this.zones.cell;
    seen.fill(0);
    const path = new Path2D();
    let any = false;
    // coins d'une case, vus dans le sens de la marche : arrière droit, arrière gauche, avant droit, avant gauche
    const BR = [0, 1, w + 1, w];
    const BL = [1, w + 1, w, 0];
    const FR = [w, 0, 1, w + 1];
    const FL = [w + 1, w, 0, 1];
    const STEP = [w, -1, -w, 1]; // sud, ouest, nord, est
    const px = [];
    const py = [];

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const s = y * w + x;
        if (f[s] > LEVEL === f[s + 1] > LEVEL || seen[s]) continue;
        // on traverse l'arête horizontale (s, s + 1) : vers le sud si l'intérieur est à l'ouest, sinon vers le nord
        let dir = f[s] > LEVEL ? 0 : 2;
        let c = dir === 0 ? s : s - w;
        px.length = py.length = 0;
        for (;;) {
          if (dir === 0) {
            if (seen[c]) break;
            seen[c] = 1;
          } else if (dir === 2) {
            if (seen[c + w]) break;
            seen[c + w] = 1;
          }
          const r = c + BR[dir];
          const l = c + BL[dir];
          const t = (f[r] - LEVEL) / (f[r] - f[l]);
          const rx = r % w;
          const lx = l % w;
          const ry = (r - rx) / w;
          const ly = (l - lx) / w;
          px.push(rx + t * (lx - rx));
          py.push(ry + t * (ly - ry));
          const fr = f[c + FR[dir]];
          const fl = f[c + FL[dir]];
          if (fr > LEVEL) {
            if (fl > LEVEL) dir = (dir + 3) % 4;
          } else if (fl > LEVEL && f[r] + f[l] + fr + fl > 4 * LEVEL) dir = (dir + 3) % 4;
          else dir = (dir + 1) % 4;
          c += STEP[dir];
        }
        if (px.length < 6) continue;
        this.ring(path, px, py, cell);
        any = true;
      }
    }
    return any ? path : null;
  }

  // Une boucle souple : on moyenne les points deux à deux, puis on passe des courbes entre leurs milieux.
  ring(path, px, py, cell) {
    const n = px.length >> 1;
    const X = i => ((px[2 * i] + px[2 * i + 1]) / 2 - HALO + 0.5) * cell;
    const Y = i => ((py[2 * i] + py[2 * i + 1]) / 2 - HALO + 0.5) * cell;
    let ax = X(n - 1);
    let ay = Y(n - 1);
    let bx = X(0);
    let by = Y(0);
    path.moveTo((ax + bx) / 2, (ay + by) / 2);
    for (let i = 0; i < n; i++) {
      ax = bx;
      ay = by;
      const j = i + 1 < n ? i + 1 : 0;
      bx = X(j);
      by = Y(j);
      path.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    path.closePath();
  }
}
