// La photo de la carte postale : Leonida vue du hublot, regard au nord, avec le ciel au fond.
// Le sol est plat, donc chaque ligne de l'image est un trait est-ouest de la carte, pris plus ou moins loin :
// il suffit d'aller le chercher dans les tuiles du bon niveau et de l'étirer sur la largeur.

const TILE = 512;
const SKY = '#f27d93';
const SEA = '#00a9c7'; // le bleu du poster à ses bords

// Où tombe le point de chute dans la photo, en fraction de la largeur et de la hauteur.
export const SPOT = { x: 0.36, y: 0.74 };

export async function aerial(map, x, y, w, h, density) {
  const f = 0.56 * w; // focale : un grand-angle
  const horizon = 0.17 * h;
  const tilt = Math.atan((h / 2 - horizon) / f);
  const dip = row => tilt + Math.atan((row - h / 2) / f); // de combien la ligne de visée pique sous l'horizon
  const depth = p => Math.cos(p - tilt) / Math.sin(p); // éloignement, pour une altitude de 1
  const spotRow = SPOT.y * h;
  const near = 2 / density; // px du poster par px de photo, au point de chute
  const alt = (near * f) / depth(dip(spotRow));
  const eyeX = x + (0.5 - SPOT.x) * w * near;
  const eyeY = y + alt / Math.tan(dip(spotRow));

  // Première passe : quelle ligne vient d'où, et à quel niveau de détail.
  const rows = [];
  const need = new Map();
  for (let row = Math.ceil(horizon) + 1; row < h; row++) {
    const s = (alt * depth(dip(row + 0.5))) / f;
    const top = eyeY - alt / Math.tan(dip(row));
    const low = eyeY - alt / Math.tan(dip(row + 1));
    if (low < 0 || top > map.height) continue;
    const left = eyeX - (s * w) / 2;
    const right = left + s * w;
    const level = Math.max(0, Math.min(4, 4 - Math.floor(Math.log2(Math.max(1, s)))));
    rows.push({ row, level, left, right, top, low });
    const b = need.get(level) || [Infinity, Infinity, -Infinity, -Infinity];
    need.set(level, [Math.min(b[0], left), Math.min(b[1], top), Math.max(b[2], right), Math.max(b[3], low)]);
  }

  const sheets = new Map();
  await Promise.all([...need].map(async ([level, box]) => sheets.set(level, await sheet(map, level, box))));

  const photo = document.createElement('canvas');
  photo.width = w;
  photo.height = h;
  const c = photo.getContext('2d');
  c.fillStyle = SKY;
  c.fillRect(0, 0, w, h);
  c.fillStyle = SEA;
  c.fillRect(0, Math.round(horizon), w, h);
  c.imageSmoothingQuality = 'high';
  for (const { row, level, left, right, top, low } of rows) {
    const { image, x0, y0, s } = sheets.get(level);
    c.drawImage(image, (left - x0) * s, (top - y0) * s, (right - left) * s, Math.max(1, (low - top) * s), 0, row, w, 1);
  }
  return photo;
}

// Assemble les tuiles d'un niveau qui couvrent une zone du poster.
async function sheet(map, level, [ax, ay, bx, by]) {
  const s = 2 ** (level - 4);
  const first = v => Math.max(0, Math.floor((v * s) / TILE));
  const last = (v, max) => Math.min(Math.ceil((max * s) / TILE) - 1, Math.floor((v * s) / TILE));
  const tx0 = first(ax), ty0 = first(ay);
  const tx1 = last(bx, map.width), ty1 = last(by, map.height);
  const image = document.createElement('canvas');
  image.width = Math.max(1, Math.min((tx1 - tx0 + 1) * TILE, Math.round(map.width * s) - tx0 * TILE));
  image.height = Math.max(1, Math.min((ty1 - ty0 + 1) * TILE, Math.round(map.height * s) - ty0 * TILE));
  const c = image.getContext('2d');
  const jobs = [];
  for (let tx = tx0; tx <= tx1; tx++) {
    for (let ty = ty0; ty <= ty1; ty++) {
      jobs.push(tile(`tiles/${level}/${tx}/${ty}.webp`).then(img => c.drawImage(img, (tx - tx0) * TILE, (ty - ty0) * TILE)));
    }
  }
  await Promise.allSettled(jobs);
  return { image, x0: (tx0 * TILE) / s, y0: (ty0 * TILE) / s, s };
}

function tile(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
