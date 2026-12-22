// La carte : Leaflet en repère « poster », 1 unité = 1 px du poster à pleine résolution.
// Latitude = −y, longitude = x. Le niveau de zoom 0 affiche le poster à 100 %.

import { Contours } from './contours.js';
import { canopy } from './canopy.js';

const L = window.L;
const TILE = 512;
const FLOOD = 'rgba(0, 145, 174, .8)'; // l'eau qui recouvre ce qui n'est pas tirable
const SHALLOW = 'rgba(190, 246, 240, .34)'; // et l'eau où l'on peut tomber

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// La montée des eaux : un calque dessiné à la demande, que Leaflet fait suivre pendant les zooms.
const Flood = L.Renderer.extend({
  options: { pane: 'overlayPane', padding: 0.2 },

  initialize(view) {
    L.Renderer.prototype.initialize.call(this, {});
    this.view = view;
    this.shape = null;
  },

  _initContainer() {
    const box = (this._container = document.createElement('div'));
    box.className = 'flood';
    this.canvas = box.appendChild(document.createElement('canvas'));
    this.plug = box.appendChild(document.createElement('canvas'));
    this.plug.className = 'flood__plug';
    this.ctx = this.canvas.getContext('2d');
    this.layers = Array.from({ length: 5 }, () => document.createElement('canvas').getContext('2d'));
  },

  _destroyContainer() {
    this._container.remove();
    delete this._container;
  },

  getEvents() {
    const events = L.Renderer.prototype.getEvents.call(this);
    events.move = this._onMove;
    return events;
  },

  // Pendant un glisser, on ne redessine que si la vue sort de ce qui est déjà peint.
  _onMove() {
    if (!this._bounds || this._map._animatingZoom || this._zoom !== this._map.getZoom()) return;
    const p = this._map.containerPointToLayerPoint([0, 0]);
    if (!this._bounds.contains(L.bounds(p, p.add(this._map.getSize())))) this._update();
  },

  _onZoomEnd() {},
  _updatePaths() {},

  _update() {
    if (this._map._animatingZoom && this._bounds) return;
    L.Renderer.prototype._update.call(this);
    this.paint();
  },

  setShape(shape) {
    this.shape = shape;
    if (this._map) this.paint();
  },

  paint() {
    const b = this._bounds;
    if (!b) return;
    const size = b.getSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(size.x * dpr);
    const h = Math.round(size.y * dpr);
    for (const cv of [this.canvas, this.plug, ...this.layers.map(c => c.canvas)]) {
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
    }
    for (const cv of [this.canvas, this.plug]) {
      cv.style.width = `${size.x}px`;
      cv.style.height = `${size.y}px`;
    }
    L.DomUtil.setPosition(this._container, b.min);

    const { zones, contours } = this.view;
    const scale = this._map.getZoomScale(this._map.getZoom(), 0) * dpr;
    const origin = this._map.latLngToLayerPoint([0, 0]).subtract(b.min).multiplyBy(dpr);
    const onMap = c => c.setTransform(scale, 0, 0, scale, origin.x, origin.y);
    const flat = (c, mode = 'source-over') => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = mode;
    };
    const [zone, wet, rim, wide, plug] = this.layers;
    const { land, water, lit, dim } = this.shape || {};

    // La zone tirable = sa part de terre, coupée au trait de côte, plus sa part d'eau, coupée de l'autre côté.
    // Les deux couvertures s'additionnent, donc aucune couture là où terre et eau sont tirables toutes les deux.
    for (const [c, path, keep] of [[zone, land, 'destination-in'], [wet, water, 'destination-out']]) {
      flat(c);
      c.clearRect(0, 0, w, h);
      if (!path) continue;
      c.fillStyle = '#fff';
      c.save();
      onMap(c);
      c.beginPath();
      c.rect(0, 0, zones.width, zones.height);
      c.clip();
      c.fill(path, 'evenodd');
      c.globalCompositeOperation = keep;
      c.fill(contours.coast, 'evenodd');
      c.restore();
    }
    if (water) {
      flat(zone, 'lighter');
      zone.drawImage(wet.canvas, 0, 0);
    }

    // Le liseré suit la zone, puis les mots à cheval passent par-dessus, entiers.
    this.trim(zone, rim, wide, plug, dpr, origin, scale);
    for (const [c, path, mode] of [[zone, lit, 'source-over'], [zone, dim, 'destination-out'], [rim, lit, 'destination-out'], [wet, lit, 'destination-out'], [wet, dim, 'destination-out']]) {
      if (!path) continue;
      flat(c, mode);
      c.fillStyle = '#fff';
      c.save();
      onMap(c);
      c.fill(path, 'evenodd');
      c.restore();
    }

    const c = this.ctx;
    this.closing = false;
    this.plug.getContext('2d').clearRect(0, 0, w, h);
    flat(c);
    c.clearRect(0, 0, w, h);
    onMap(c);
    c.fillStyle = FLOOD;
    c.fillRect(0, 0, zones.width, zones.height);
    flat(c, 'destination-out');
    c.drawImage(zone.canvas, 0, 0);
    if (water) {
      flat(wet, 'source-in');
      wet.fillStyle = SHALLOW;
      wet.fillRect(0, 0, w, h);
      flat(c);
      c.drawImage(wet.canvas, 0, 0);
    }

    flat(c);
    if (land || water) c.drawImage(rim.canvas, 0, 0);
  },

  // Le liseré blanc : la zone décalée tout autour, moins la zone elle-même. On le retire là où l'eau n'est qu'un filet
  // (rivières, canaux, mares vus de loin), sinon l'intérieur des terres se couvre de gribouillis.
  trim(zone, rim, wide, tmp, dpr, origin, scale) {
    const { width: w, height: h } = this.canvas;
    const thin = Math.max(1.1, Math.min(2, 2.6 + 0.45 * this._map.getZoom())) * dpr; // plus fin quand on voit de loin
    const gap = 2.2 * dpr;
    for (const c of [rim, wide, tmp]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, w, h);
    }
    // on ne travaille que là où il y a quelque chose à cerner
    const { box } = this.shape || {};
    if (!box) return;
    const edge = 8 * dpr + 12 * scale; // le trait, et deux cases de débord
    const x0 = Math.max(0, Math.floor(origin.x + box[0] * scale - edge));
    const y0 = Math.max(0, Math.floor(origin.y + box[1] * scale - edge));
    const bw = Math.min(w, Math.ceil(origin.x + box[2] * scale + edge)) - x0;
    const bh = Math.min(h, Math.ceil(origin.y + box[3] * scale + edge)) - y0;
    if (bw <= 0 || bh <= 0) return;
    const around = (to, from, r) => {
      to.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 8; k++) to.drawImage(from.canvas, x0, y0, bw, bh, x0 + Math.cos((k * Math.PI) / 4) * r, y0 + Math.sin((k * Math.PI) / 4) * r, bw, bh);
    };
    around(tmp, zone, gap); // la zone gonflée referme les filets d'eau…
    tmp.globalCompositeOperation = 'source-out';
    tmp.fillStyle = '#fff';
    tmp.fillRect(x0, y0, bw, bh); // …il ne reste que l'eau large
    around(wide, tmp, gap + thin + 0.5 * dpr);
    around(rim, zone, thin);
    rim.globalCompositeOperation = 'destination-out';
    rim.drawImage(zone.canvas, 0, 0);
    rim.globalCompositeOperation = 'destination-in';
    rim.drawImage(wide.canvas, 0, 0);
  },

  // Referme l'eau autour d'un point (en px du calque) : tout est noyé, sauf la zone dans un cercle de rayon r.
  iris(x, y, r, dpr) {
    const [zone, , rim, , plug] = this.layers;
    const { width: w, height: h } = this.canvas;
    if (!this.closing) {
      this.closing = true;
      const c = this.ctx; // le liseré quitte le fond : il ne doit plus se voir que dans le cercle
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(rim.canvas, 0, 0);
      c.globalCompositeOperation = 'destination-over';
      plug.globalCompositeOperation = 'copy';
      plug.drawImage(rim.canvas, 0, 0);
      plug.globalCompositeOperation = 'source-in';
      plug.fillStyle = FLOOD;
      plug.fillRect(0, 0, w, h);
      c.drawImage(plug.canvas, 0, 0);
      plug.globalCompositeOperation = 'copy';
      plug.drawImage(zone.canvas, 0, 0);
      plug.globalCompositeOperation = 'source-in';
      plug.fillRect(0, 0, w, h);
    }
    const p = this.plug.getContext('2d');
    p.globalCompositeOperation = 'copy';
    p.drawImage(plug.canvas, 0, 0);
    p.globalCompositeOperation = 'destination-out';
    p.beginPath();
    p.arc(x, y, r, 0, 2 * Math.PI);
    p.fill();
    p.globalCompositeOperation = 'source-over';
    p.save();
    p.clip();
    p.drawImage(rim.canvas, 0, 0);
    p.restore();
    p.lineWidth = 3 * dpr;
    p.strokeStyle = '#fff';
    p.stroke();
  },
});

export class MapView {
  constructor(el, zones) {
    this.zones = zones;
    this.contours = new Contours(zones);
    const { width: W, height: H } = zones;
    this.bounds = L.latLngBounds([-H, 0], [0, W]);
    const map = (this.map = L.map(el, {
      crs: L.CRS.Simple,
      minZoom: -4.5,
      maxZoom: 1,
      zoomSnap: 0,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 120,
      maxBounds: this.bounds.pad(0.12),
      maxBoundsViscosity: 0.9,
      zoomControl: false,
      attributionControl: false,
      bounceAtZoomLimits: false,
      keyboardPanDelta: 120,
    }));
    this.home();
    L.tileLayer('tiles/{z}/{x}/{y}.webp', {
      tileSize: TILE,
      zoomOffset: 4,
      minNativeZoom: -4,
      maxNativeZoom: 0,
      minZoom: -5,
      maxZoom: 1,
      noWrap: true,
      bounds: this.bounds,
      keepBuffer: 4,
    }).addTo(map);
    this.flood = new Flood(this).addTo(map);
    this.trail = L.layerGroup().addTo(map);
    this.marker = null;
  }

  ll(x, y) {
    return L.latLng(-y, x);
  }

  home(animate = false) {
    this.map.fitBounds(this.bounds, { padding: [8, 8], animate });
  }

  // Montre un jeu de filtres : tout ce qui n'est pas tirable passe sous l'eau.
  show(mask, res) {
    this.flood.setShape(res.total ? this.contours.trace(mask, res) : {});
  }

  // L'eau se retire (on veut voir où l'on est tombé) ou remonte.
  ebb(low) {
    this.map.getContainer().classList.toggle('is-low', low);
  }

  // Coordonnées d'un point du poster, en px depuis le coin haut-gauche de la carte.
  screen(x, y) {
    return this.map.latLngToContainerPoint(this.ll(x, y));
  }

  // Vole vers un point en le plaçant à `at` (px depuis le coin haut-gauche de la carte).
  flyTo(x, y, zoom, at = null, duration = 1.1) {
    const size = this.map.getSize();
    const target = this.ll(x, y);
    let center = target;
    if (at) {
      const off = L.point(at[0] - size.x / 2, at[1] - size.y / 2);
      center = this.map.unproject(this.map.project(target, zoom).subtract(off), zoom);
    }
    if (duration <= 0 || reduced()) {
      this.map.setView(center, zoom, { animate: false });
      return Promise.resolve();
    }
    this.map.flyTo(center, zoom, { duration, easeLinearity: 0.25 });
    return this.settled(duration);
  }

  // Cadre une zone (x0, y0, x1, y1 en px du poster) si elle n'est pas déjà entièrement à l'écran.
  frame(bbox, duration = 0.5) {
    const b = L.latLngBounds(this.ll(bbox[0], bbox[3]), this.ll(bbox[2], bbox[1]));
    if (this.map.getBounds().contains(b)) return Promise.resolve();
    this.map.flyToBounds(b, { padding: [40, 40], duration, maxZoom: Math.max(-2, this.map.getZoom()) });
    return this.settled(duration);
  }

  settled(duration) {
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        this.map.off('moveend', done);
        resolve();
      };
      const timer = setTimeout(done, duration * 1000 + 400);
      this.map.on('moveend', done);
    });
  }

  // L'eau se referme en cercle autour du point, jusqu'à ne laisser qu'un îlot.
  closeIn(x, y, ms) {
    const { flood } = this;
    const { width: w, height: h } = flood.canvas;
    const dpr = w / parseFloat(flood.canvas.style.width);
    const at = this.map.latLngToLayerPoint(this.ll(x, y)).subtract(flood._bounds.min).multiplyBy(dpr);
    const near = 34 * dpr;
    const far = Math.max(near, Math.hypot(Math.max(at.x, w - at.x), Math.max(at.y, h - at.y)) * 0.7);
    return new Promise(resolve => {
      const t0 = performance.now();
      const step = now => {
        const t = Math.max(0, Math.min(1, (now - t0) / ms));
        flood.iris(at.x, at.y, near + (far - near) * (1 - t) ** 3, dpr);
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  // Pose la toile sur le point de chute.
  land(x, y, { onClick, label, size = 52 } = {}) {
    this.lift();
    const icon = L.divIcon({ className: 'chute', iconSize: [size, size], iconAnchor: [size / 2, size / 2], html: canopy(size) });
    this.marker = L.marker(this.ll(x, y), { icon, keyboard: true, title: label, alt: label, zIndexOffset: 1000 }).addTo(this.map);
    if (onClick) this.marker.on('click', onClick);
  }

  lift() {
    if (this.marker) this.map.removeLayer(this.marker);
    this.marker = null;
  }

  // Les anciens points de chute, en petits ronds.
  showTrail(spots, onClick) {
    this.trail.clearLayers();
    for (const s of spots) {
      const icon = L.divIcon({ className: 'crumb', iconSize: [20, 20], iconAnchor: [10, 10] });
      L.marker(this.ll(s.x, s.y), { icon, title: s.name, keyboard: false }).on('click', () => onClick(s)).addTo(this.trail);
    }
  }
}
