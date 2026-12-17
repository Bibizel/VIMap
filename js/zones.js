// Zonage de Leonida : une grille de 897 × 1251 cases de 6 px du poster (≈ 16 m de côté).
// Chaque case porte cinq informations : milieu, comté, lieu, point d'intérêt et drapeaux.

export const LAND = [5, 6, 7, 4, 9, 8, 10];
export const WATER = [3, 2, 1];
export const DOMAINS = { land: LAND, water: WATER, any: [...LAND, ...WATER] };

const M_PER_PX = 1609.344 / 600; // légende du poster : 1 mile = 600 px
export const KM2_PER_CELL = (6 * M_PER_PX) ** 2 / 1e6;

export const pxToKm = px => (px * M_PER_PX) / 1000;

export async function loadZones(base = 'data/') {
  const get = async (url, kind) => {
    const r = await fetch(base + url);
    if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
    return r[kind]();
  };
  const [meta, b64] = await Promise.all([get('zones.json', 'json'), get('zones.grid.txt', 'text')]);
  return new Zones(meta, await inflate(fromBase64(b64.trim())));
}

// La grille voyage en base64 (flux zlib), pour être servie partout comme du simple texte.
function fromBase64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function inflate(buf) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Ce navigateur ne sait pas décompresser les données (DecompressionStream).');
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Lieux qui servent de repères dans les descriptions (les comtés et océans sont trop vastes).
const LANDMARK_KINDS = new Set(['district', 'town', 'island', 'nature', 'water_in', 'poi']);

export class Zones {
  constructor(meta, bytes) {
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== 'VIMZ') throw new Error('zones.grid.txt : format inconnu');
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const W = dv.getUint16(4, true);
    const H = dv.getUint16(6, true);
    const N = W * H;
    const plane = k => bytes.subarray(9 + k * N, 9 + (k + 1) * N);

    this.meta = meta;
    this.W = W;
    this.H = H;
    this.N = N;
    this.cell = meta.grid.cell;
    this.width = meta.map.width;
    this.height = meta.map.height;
    this.terrain = plane(0);
    this.county = plane(1);
    this.area = plane(2);
    this.poi = plane(3);
    this.flags = plane(4);

    this.places = meta.places;
    this.byKey = new Map(this.places.map(p => [p.key, p]));
    this.byId = [];
    for (const p of this.places) this.byId[p.id] = p;
    this.landmarks = this.places.filter(p => LANDMARK_KINDS.has(p.kind) && p.cells > 0);

    // catégorie de chaque point d'intérêt, sous forme de bit
    this.catKeys = [...new Set(this.places.filter(p => p.cat).map(p => p.cat))];
    this.catBit = new Uint8Array(256);
    for (const p of this.places) if (p.cat) this.catBit[p.id] = 1 << this.catKeys.indexOf(p.cat);

    this.mask = new Uint8Array(N);
    this.last = null;
  }

  // Évalue un jeu de filtres. Renvoie les comptes « un filtre de moins » qui servent
  // à griser ce qui ne mène nulle part, et remplit this.mask (1 = case tirable).
  evaluate(f, mask = this.mask) {
    const { N, terrain, county, area, poi, flags, catBit } = this;

    const domain = DOMAINS[f.domain] || DOMAINS.land;
    const inDomain = new Uint8Array(16);
    for (const t of domain) inDomain[t] = 1;
    const explicit = (f.terrains || []).filter(t => inDomain[t]);
    const okTerrain = new Uint8Array(16);
    for (const t of explicit.length ? explicit : domain) okTerrain[t] = 1;

    const placeLUT = new Uint8Array(256);
    let anyPlace = false;
    for (const key of f.places || []) {
      const p = this.byKey.get(key);
      if (!p) continue;
      for (const id of p.ids) placeLUT[id] = 1;
      anyPlace = true;
    }

    let catMask = 0;
    for (const c of f.cats || []) {
      const i = this.catKeys.indexOf(c);
      if (i >= 0) catMask |= 1 << i;
    }
    const req = f.flags | 0;

    const tAll = new Uint32Array(16); // par milieu, sans le filtre de milieu
    const tElig = new Uint32Array(16); // par milieu, tous filtres appliqués
    const idCount = new Uint32Array(256); // par lieu, sans le filtre de lieu
    const catCount = new Uint32Array(8); // par catégorie, sans le filtre de catégorie
    const flagCount = new Uint32Array(8); // par drapeau, parmi les cases tirables
    let total = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    const W = this.W;
    mask.fill(0);

    for (let i = 0; i < N; i++) {
      const t = terrain[i];
      if (inDomain[t] === 0) continue; // inDomain[0] vaut 0 : hors carte
      const fl = flags[i];
      if ((fl & req) !== req) continue;
      const p = poi[i];
      const okC = catMask === 0 || (catBit[p] & catMask) !== 0;
      const a = area[i];
      const c = county[i];
      const okP = !anyPlace || (placeLUT[a] | placeLUT[c] | placeLUT[p]) === 1;
      const okT = okTerrain[t] === 1;

      if (okC && okP) tAll[t]++;
      if (okT && okC) {
        idCount[a]++;
        idCount[c]++;
        idCount[p]++;
      }
      if (okT && okP && p) {
        const b = catBit[p];
        if (b) catCount[31 - Math.clz32(b)]++;
      }
      if (okT && okP && okC) {
        mask[i] = 1;
        total++;
        tElig[t]++;
        for (let b = 0; b < 5; b++) if (fl & (1 << b)) flagCount[b]++;
        const x = i % W;
        const y = (i - x) / W;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    idCount[0] = 0;

    const B = this.cell;
    const domainCells = domain.reduce((s, t) => s + this.meta.terrainCounts[t], 0);
    const res = {
      total,
      km2: total * KM2_PER_CELL,
      share: total / domainCells,
      domain: f.domain in DOMAINS ? f.domain : 'land',
      tAll,
      tElig,
      idCount,
      catCount,
      flagCount,
      explicit,
      cells: total ? [x0, y0, x1, y1] : null,
      bbox: total ? [x0 * B, y0 * B, Math.min((x1 + 1) * B, this.width), Math.min((y1 + 1) * B, this.height)] : null,
      balance: !!f.balance && explicit.length > 1,
    };
    if (mask === this.mask) this.last = res;
    return res;
  }

  // Compte des cases d'un lieu ou d'une liste de lieux, d'après le dernier calcul.
  countFor(keys, res = this.last) {
    if (!res) return 0;
    const seen = new Set();
    let n = 0;
    for (const key of keys) {
      const p = this.byKey.get(key);
      if (!p) continue;
      for (const id of p.ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        n += res.idCount[id];
      }
    }
    return n;
  }

  // Tirage exact : milieu d'abord (équilibré si demandé), puis case, puis point dans la case.
  pick(rand = Math.random, res = this.last) {
    if (!res || !res.total) return null;
    const { tElig } = res;
    let t = -1;
    if (res.balance) {
      // Chaque milieu coché a sa chance, sauf les miettes (quelques cases isolées).
      const w = res.explicit.map(k => Math.min(1, tElig[k] / 40));
      const sum = w.reduce((s, v) => s + v, 0);
      let r = rand() * sum;
      for (let j = 0; j < w.length; j++) {
        r -= w[j];
        if (r < 0 && w[j] > 0) { t = res.explicit[j]; break; }
      }
      if (t < 0) t = res.explicit.find(k => tElig[k] > 0);
    }
    let i;
    if (t >= 0) {
      let k = Math.floor(rand() * tElig[t]);
      const { mask, terrain, N } = this;
      for (i = 0; i < N; i++) if (mask[i] && terrain[i] === t && k-- === 0) break;
    } else {
      let k = Math.floor(rand() * res.total);
      const { mask, N } = this;
      for (i = 0; i < N; i++) if (mask[i] && k-- === 0) break;
    }
    return this.pointIn(i, rand);
  }

  // Tirage rapide et approximatif, pour l'animation de roulette.
  teaser(rand = Math.random) {
    const res = this.last;
    if (!res || !res.total) return null;
    const { mask, W } = this;
    const [x0, y0, x1, y1] = res.cells;
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    for (let tries = 0; tries < 200000; tries++) {
      const i = (y0 + Math.floor(rand() * h)) * W + x0 + Math.floor(rand() * w);
      if (mask[i]) return this.pointIn(i, rand);
    }
    return null;
  }

  pointIn(i, rand = Math.random) {
    const B = this.cell;
    const cx = i % this.W;
    const cy = (i - cx) / this.W;
    const x = Math.min(this.width - 1, (cx + 0.15 + 0.7 * rand()) * B);
    const y = Math.min(this.height - 1, (cy + 0.15 + 0.7 * rand()) * B);
    return { x: Math.round(x), y: Math.round(y) };
  }

  indexAt(x, y) {
    const cx = Math.max(0, Math.min(this.W - 1, Math.floor(x / this.cell)));
    const cy = Math.max(0, Math.min(this.H - 1, Math.floor(y / this.cell)));
    return cy * this.W + cx;
  }

  // Tout ce qu'on sait d'un point de la carte.
  describe(x, y) {
    const i = this.indexAt(x, y);
    const t = this.terrain[i];
    const area = this.byId[this.area[i]] || null;
    const county = this.byId[this.county[i]] || null;
    const poi = this.byId[this.poi[i]] || null;
    const flags = this.flags[i];
    const place = poi || area;
    const exclude = new Set([area?.key, poi?.key, area?.parent, area?.name, poi?.name].filter(Boolean));
    const landmark = this.nearest(x, y, p => !exclude.has(p.key) && !exclude.has(p.name) && !(area && p.parent === area.key));
    const dt = this.byKey.get('downtown');
    return {
      x, y, terrain: t, area, county, poi, place, flags, landmark,
      cell: posterCell(x, y, this.meta.poster),
      toDowntown: dt ? pxToKm(Math.hypot(dt.x - x, dt.y - y)) : null,
    };
  }

  nearest(x, y, accept = () => true) {
    let best = null;
    let bd = Infinity;
    for (const p of this.landmarks) {
      if (!accept(p)) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return null;
    return { place: best, km: pxToKm(bd), dir: direction(x, y, best.x, best.y) };
  }
}

// Case du quadrillage du poster : colonnes 1 à 9, lignes A à M.
export function posterCell(x, y, poster) {
  let col = 1;
  for (const v of poster.colLines) if (x >= v) col++;
  let row = 0;
  for (const v of poster.rowLines) if (y >= v) row++;
  return { col, row: String.fromCharCode(65 + row), rowIndex: row };
}

const DIRS = ['à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
// Direction dans laquelle se trouve (x2, y2) vu depuis (x1, y1). L'axe y du poster pointe vers le sud.
export function direction(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return DIRS[k];
}

export function formatKm(km) {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

export function formatArea(km2) {
  if (km2 <= 0) return '0 km²';
  if (km2 < 0.1) return `${Math.max(1, Math.round(km2 * 100))} ha`;
  return `${km2.toLocaleString('fr-FR', { maximumFractionDigits: km2 < 10 ? 1 : 0 })} km²`;
}
