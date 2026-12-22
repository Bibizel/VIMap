// Zonage de Leonida : une grille de 897 × 1251 cases de 6 px du poster (≈ 16 m de côté).
// Chaque case porte cinq informations : milieu, comté, lieu, lieu précis et drapeaux.
// La grille sert à compter et à tirer. Le dessin des zones, lui, est dans contours.js.

export const LAND = [5, 6, 7, 4, 9, 8, 11, 10];
export const WATER = [3, 2, 1];
const IS_WATER = new Uint8Array(16);
for (const t of WATER) IS_WATER[t] = 1;
export const isWater = t => IS_WATER[t] === 1;

const M_PER_PX = 1609.344 / 600; // légende du poster : 1 mile = 600 px
export const KM2_PER_CELL = (6 * M_PER_PX) ** 2 / 1e6;

const pxToKm = px => (px * M_PER_PX) / 1000;

export async function loadZones(base = 'data/') {
  const get = async (url, kind) => {
    const r = await fetch(base + url);
    if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
    return r[kind]();
  };
  const unpack = async url => inflate(fromBase64((await get(url, 'text')).trim()));
  const [meta, grid, coast, names] = await Promise.all([get('zones.json', 'json'), ...['zones.grid.txt', 'cote.txt', 'noms.txt'].map(unpack)]);
  return new Zones(meta, grid, readRings(coast), readNames(names));
}

// Des boucles fermées, au demi-pixel du poster : le trait de côte (une boucle dans une autre est un lac)…
function readRings(bytes, start = 0) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rings = [];
  let o = start + 4;
  for (let k = dv.getUint32(start, true); k > 0; k--) {
    const n = dv.getUint16(o, true);
    let x = dv.getInt32(o + 2, true);
    let y = dv.getInt32(o + 6, true);
    o += 10;
    const ring = new Float32Array(n * 2);
    ring[0] = x / 2;
    ring[1] = y / 2;
    for (let i = 1; i < n; i++, o += 4) {
      x += dv.getInt16(o, true);
      y += dv.getInt16(o + 2, true);
      ring[i * 2] = x / 2;
      ring[i * 2 + 1] = y / 2;
    }
    rings.push(ring);
  }
  return rings;
}

// …ou les grands noms et les écussons imprimés sur le poster : combien de boucles pour chacun, puis les boucles.
function readNames(bytes) {
  const [n, ...sizes] = new Uint16Array(bytes.slice(0, 2 + 2 * (bytes[0] + 256 * bytes[1])).buffer);
  const rings = readRings(bytes, 2 + 2 * n);
  return sizes.map(k => rings.splice(0, k));
}

// Les données voyagent en base64 (flux zlib), pour être servies partout comme du simple texte.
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
  constructor(meta, bytes, coast, names) {
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== 'VIMZ') throw new Error('zones.grid.txt : format inconnu');
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const W = dv.getUint16(4, true);
    const H = dv.getUint16(6, true);
    const N = W * H;
    const plane = k => bytes.subarray(9 + k * N, 9 + (k + 1) * N);

    this.meta = meta;
    this.coast = coast;
    this.names = names;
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

  // Évalue un jeu de filtres { groups, places, cats, flags, balance } et remplit `mask` (1 = case tirable).
  // `groups` liste les choix de milieu, chacun étant une liste de milieux : [[8], [3, 2, 1]] = forêt, ou toute l'eau.
  // Renvoie aussi les comptes « sans ce filtre-là », qui disent ce que donnerait chaque autre choix.
  evaluate(f, mask = this.mask) {
    const { N, terrain, county, area, poi, flags, catBit } = this;

    const groups = f.groups?.length ? f.groups : [LAND];
    const okTerrain = new Uint8Array(16);
    for (const g of groups) for (const t of g) okTerrain[t] = 1;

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
      if (t === 0) continue; // hors carte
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
        for (let b = 0; b < 4; b++) if (fl & (1 << b)) flagCount[b]++;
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
    const wet = WATER.reduce((s, t) => s + tElig[t], 0);
    const res = {
      total,
      wet, // dont cases d'eau
      km2: total * KM2_PER_CELL,
      tAll,
      tElig,
      idCount,
      catCount,
      flagCount,
      groups,
      cells: total ? [x0, y0, x1, y1] : null,
      bbox: total ? [x0 * B, y0 * B, Math.min((x1 + 1) * B, this.width), Math.min((y1 + 1) * B, this.height)] : null,
      balance: !!f.balance && groups.length > 1,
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

  // Tirage : milieu d'abord (à chances égales si demandé), puis case, puis point dans la case.
  // `fits(x, y)` dit si le point tombe bien dans la zone telle qu'elle est dessinée ; sinon on retire.
  pick(fits = null, rand = Math.random, res = this.last) {
    let p = null;
    for (let tries = 0; tries < 60; tries++) {
      p = this.pickOnce(rand, res);
      if (!p || !fits || fits(p.x, p.y)) break;
    }
    return p;
  }

  pickOnce(rand, res) {
    if (!res || !res.total) return null;
    const { mask, terrain, N } = this;
    const size = g => g.reduce((n, t) => n + res.tElig[t], 0);
    let among = null; // les milieux où tirer ; null = partout, au prorata des surfaces
    if (res.balance) {
      // Chaque choix a sa chance, sauf les miettes (quelques cases isolées).
      const w = res.groups.map(g => Math.min(1, size(g) / 40));
      let r = rand() * w.reduce((s, v) => s + v, 0);
      among = res.groups.find((g, j) => (r -= w[j]) < 0 && w[j] > 0) || res.groups.find(g => size(g) > 0);
    }
    let k = Math.floor(rand() * (among ? size(among) : res.total));
    let i = 0;
    for (; i < N; i++) if (mask[i] && (!among || among.includes(terrain[i])) && k-- === 0) break;
    return this.pointIn(i, rand);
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
    const exclude = new Set([area?.key, poi?.key, area?.parent, area?.name, poi?.name].filter(Boolean));
    const landmark = this.nearest(x, y, p => !exclude.has(p.key) && !exclude.has(p.name) && !(area && p.parent === area.key));
    return { x, y, terrain: t, area, county, poi, flags, landmark, cell: posterCell(x, y, this.meta.poster) };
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
    return { place: best, km: pxToKm(bd), dir: direction(best.x, best.y, x, y) };
  }
}

// Case du quadrillage du poster : colonnes 1 à 9, lignes A à M.
function posterCell(x, y, poster) {
  let col = 1;
  for (const v of poster.colLines) if (x >= v) col++;
  let row = 0;
  for (const v of poster.rowLines) if (y >= v) row++;
  return { col, row: String.fromCharCode(65 + row) };
}

const DIRS = ['à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
// Où se trouve (x2, y2) vu depuis (x1, y1). L'axe y du poster pointe vers le sud.
function direction(x1, y1, x2, y2) {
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
