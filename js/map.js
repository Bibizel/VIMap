// La carte : Leaflet en repère « poster », 1 unité = 1 px du poster à pleine résolution.
// Latitude = −y, longitude = x. Le niveau de zoom 0 affiche le poster à 100 %.

const L = window.L;
const TILE = 512;
const SEA = '#00A9C7';
// voile posé sur ce qui ne correspond pas aux filtres : encre du lagon, à 58 %
const VEIL = ((148 << 24) | (53 << 16) | (46 << 8) | 11) >>> 0;

// Un ImageOverlay qui accepte un <canvas> : on le repeint sans réencoder d'image.
const CanvasOverlay = L.ImageOverlay.extend({
  _initImage() {
    const el = (this._image = this._url);
    L.DomUtil.addClass(el, 'leaflet-image-layer');
    if (this._zoomAnimated) L.DomUtil.addClass(el, 'leaflet-zoom-animated');
    if (this.options.className) L.DomUtil.addClass(el, this.options.className);
    el.onselectstart = L.Util.falseFn;
    el.onmousemove = L.Util.falseFn;
  },
});

const PIN = `<svg class="pin__body" viewBox="0 0 44 58" aria-hidden="true">
  <path d="M22 56C12 41 4 32 4 21a18 18 0 0 1 36 0c0 11-8 20-18 35z" fill="#EE6F8C" stroke="#0B2E35" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="22" cy="21" r="9.5" fill="#FFF3E1" stroke="#0B2E35" stroke-width="2.5"/>
  <path d="m22 15.2 1.7 3.6 3.9.5-2.9 2.7.8 3.9-3.5-1.9-3.5 1.9.8-3.9-2.9-2.7 3.9-.5z" fill="#FFC845" stroke="#0B2E35" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`;

export class MapView {
  constructor(el, zones) {
    this.zones = zones;
    const W = zones.width;
    const H = zones.height;
    this.bounds = L.latLngBounds([-H, 0], [0, W]);
    const map = (this.map = L.map(el, {
      crs: L.CRS.Simple,
      minZoom: -4,
      maxZoom: 1,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 120,
      maxBounds: this.bounds.pad(0.1),
      maxBoundsViscosity: 0.9,
      zoomControl: false,
      attributionControl: false,
      bounceAtZoomLimits: false,
      keyboardPanDelta: 120,
    }));
    this.tiles = L.tileLayer('tiles/{z}/{x}/{y}.webp', {
      tileSize: TILE,
      zoomOffset: 4,
      minNativeZoom: -4,
      maxNativeZoom: 0,
      minZoom: -4,
      maxZoom: 1,
      noWrap: true,
      bounds: this.bounds,
      keepBuffer: 4,
      className: 'tiles',
    }).addTo(map);

    // Voile : une case de la grille = un pixel du canvas.
    const cv = (this.veilCanvas = document.createElement('canvas'));
    cv.width = zones.W;
    cv.height = zones.H;
    const gridBounds = L.latLngBounds([-zones.H * zones.cell, 0], [0, zones.W * zones.cell]);
    this.veil = new CanvasOverlay(cv, gridBounds, { className: 'veil', interactive: false }).addTo(map);
    this.veilCtx = cv.getContext('2d');
    this.veilImg = this.veilCtx.createImageData(zones.W, zones.H);
    this.veilU32 = new Uint32Array(this.veilImg.data.buffer);

    this.marker = null;
    this.blips = L.layerGroup().addTo(map);
    this.trail = L.layerGroup().addTo(map);
    this.home();
  }

  ll(x, y) {
    return L.latLng(-y, x);
  }

  // Hors du poster, la mer prend la teinte du voile quand la mer n'est pas tirable.
  setSeaVeiled(on) {
    this.map.getContainer().classList.toggle('sea-veiled', on);
  }

  home(animate = false) {
    const pad = this.homePadding || [16, 16];
    this.map.fitBounds(this.bounds, { padding: pad, animate });
  }

  paintVeil(mask) {
    const u = this.veilU32;
    for (let i = 0, n = mask.length; i < n; i++) u[i] = mask[i] ? 0 : VEIL;
    this.veilCtx.putImageData(this.veilImg, 0, 0);
  }

  // Coordonnées de l'écran (dans le conteneur de la carte) d'un point du poster.
  screen(x, y) {
    return this.map.latLngToContainerPoint(this.ll(x, y));
  }

  // Vole vers un point en le plaçant à `at` (px depuis le coin haut-gauche du conteneur).
  flyTo(x, y, zoom, at = null, duration = 1.1) {
    const size = this.map.getSize();
    const target = this.ll(x, y);
    let center = target;
    if (at) {
      const off = L.point(at[0] - size.x / 2, at[1] - size.y / 2);
      center = this.map.unproject(this.map.project(target, zoom).subtract(off), zoom);
    }
    if (duration <= 0) this.map.setView(center, zoom, { animate: false });
    else this.map.flyTo(center, zoom, { duration, easeLinearity: 0.25 });
    return new Promise(resolve => {
      if (duration <= 0) return resolve();
      const done = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(done, duration * 1000 + 400);
      this.map.once('moveend', done);
    });
  }

  // Cadre une zone (x0, y0, x1, y1 en px du poster) si elle n'est pas déjà bien visible.
  frame(bbox, padding = [40, 40], duration = 0.7) {
    const b = L.latLngBounds(this.ll(bbox[0], bbox[3]), this.ll(bbox[2], bbox[1]));
    const view = this.map.getBounds();
    const zoomNow = this.map.getZoom();
    const zoomFit = this.map.getBoundsZoom(b, false, L.point(padding));
    if (view.contains(b) && zoomNow <= zoomFit + 0.01) return Promise.resolve(false);
    return new Promise(resolve => {
      const done = () => { clearTimeout(timer); resolve(true); };
      const timer = setTimeout(done, duration * 1000 + 400);
      this.map.once('moveend', done);
      this.map.flyToBounds(b, { padding, duration, maxZoom: Math.max(zoomNow, -1) });
    });
  }

  blip(x, y, final = false) {
    const icon = L.divIcon({ className: final ? 'blip blip--final' : 'blip', iconSize: [18, 18], iconAnchor: [9, 9], html: '<i></i>' });
    const m = L.marker(this.ll(x, y), { icon, interactive: false, keyboard: false }).addTo(this.blips);
    if (!final) setTimeout(() => this.blips.removeLayer(m), 700);
    return m;
  }

  clearBlips() {
    this.blips.clearLayers();
  }

  drop(x, y, { onClick, label } = {}) {
    if (this.marker) this.map.removeLayer(this.marker);
    const icon = L.divIcon({
      className: 'pin',
      iconSize: [44, 58],
      iconAnchor: [22, 56],
      html: `<span class="pin__sonar"></span><span class="pin__sonar pin__sonar--late"></span><span class="pin__shadow"></span>${PIN}`,
    });
    this.marker = L.marker(this.ll(x, y), { icon, keyboard: true, title: label || 'Spot tiré', riseOnHover: true, zIndexOffset: 1000 }).addTo(this.map);
    if (onClick) this.marker.on('click', onClick);
    return this.marker;
  }

  // Les anciens spots du carnet, en petits points.
  showTrail(spots, onClick) {
    this.trail.clearLayers();
    for (const s of spots) {
      const icon = L.divIcon({ className: 'crumb', iconSize: [12, 12], iconAnchor: [6, 6], html: '<i></i>' });
      const m = L.marker(this.ll(s.x, s.y), { icon, title: s.name, keyboard: false }).addTo(this.trail);
      m.on('click', () => onClick(s));
    }
  }

  // Règles façon poster (colonnes 1–9, lignes A–M) qui suivent la carte.
  attachRulers(xEl, yEl) {
    const { colLines, rowLines } = this.zones.meta.poster;
    const W = this.zones.width;
    const H = this.zones.height;
    const edges = (lines, max) => [0, ...lines, max];
    const build = (el, lines, max, label) => {
      const e = edges(lines, max);
      const bands = e.slice(0, -1).map((a, i) => {
        const s = document.createElement('span');
        s.className = 'ruler__band';
        s.textContent = label(i);
        el.appendChild(s);
        return { a, b: e[i + 1], el: s };
      });
      const ticks = lines.map(v => {
        const t = document.createElement('i');
        t.className = 'ruler__tick';
        el.appendChild(t);
        return { v, el: t };
      });
      return { bands, ticks };
    };
    this.rx = build(xEl, colLines, W, i => String(i + 1));
    this.ry = build(yEl, rowLines, H, i => String.fromCharCode(65 + i));
    const update = () => this.updateRulers();
    this.map.on('move zoom resize viewreset', update);
    update();
  }

  updateRulers() {
    if (!this.rx) return;
    const size = this.map.getSize();
    const px = v => this.map.latLngToContainerPoint(this.ll(v, 0)).x;
    const py = v => this.map.latLngToContainerPoint(this.ll(0, v)).y;
    const place = (r, pos, len, horiz) => {
      for (const band of r.bands) {
        const p0 = pos(band.a);
        const p1 = pos(band.b);
        const lo = Math.max(p0, 0);
        const hi = Math.min(p1, len);
        const show = hi - lo >= 18;
        band.el.style.visibility = show ? 'visible' : 'hidden';
        if (show) {
          band.el.style.transform = horiz ? `translateX(${lo}px)` : `translateY(${lo}px)`;
          band.el.style[horiz ? 'width' : 'height'] = `${hi - lo}px`;
        }
      }
      for (const t of r.ticks) {
        const p = pos(t.v);
        const show = p > 0 && p < len;
        t.el.style.visibility = show ? 'visible' : 'hidden';
        if (show) t.el.style.transform = horiz ? `translateX(${p}px)` : `translateY(${p}px)`;
      }
    };
    place(this.rx, px, size.x, true);
    place(this.ry, py, size.y, false);
  }

  markCell(cell) {
    if (!this.rx) return;
    this.rx.bands.forEach((b, i) => b.el.classList.toggle('is-hit', !!cell && i === cell.col - 1));
    this.ry.bands.forEach((b, i) => b.el.classList.toggle('is-hit', !!cell && i === cell.rowIndex));
  }

  // Compose un morceau de carte autour d'un point à partir des tuiles (pour la carte postale).
  async crop(x, y, w, h, level = 4) {
    const s = 2 ** (level - 4);
    const left = Math.round(x * s - w / 2);
    const top = Math.round(y * s - h / 2);
    const nx = Math.ceil((this.zones.width * s) / TILE);
    const ny = Math.ceil((this.zones.height * s) / TILE);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, w, h);
    const jobs = [];
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w - 1) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + h - 1) / TILE); ty++) {
        if (tx < 0 || ty < 0 || tx >= nx || ty >= ny) continue;
        jobs.push(
          loadImage(`tiles/${level}/${tx}/${ty}.webp`).then(img => ctx.drawImage(img, tx * TILE - left, ty * TILE - top)),
        );
      }
    }
    await Promise.allSettled(jobs);
    // virage « carte postale des années 80 » : les blancs passent à la pêche, le reste chauffe un peu
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FFC878');
    g.addColorStop(1, '#FF8FB0');
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return new Promise(resolve => cv.toBlob(b => resolve(b ? URL.createObjectURL(b) : null), 'image/webp', 0.9));
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
