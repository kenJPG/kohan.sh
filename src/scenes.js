// One small world, drawn for whichever piece is being read. Everything else on the page is a still picture.
import { World } from './world/world';
import { BLOCKS, id, tile, TILES_URL, MOBS_URL } from './world/blocks';
import { Grid } from './world/grid';
import { sunMatrix } from './world/light';
import { buildIsland } from './world/island';
import { multiply, perspective, rotateY, scale, translation, view } from './world/mat4';
import { airfield } from './world/acts/airfield';
import { dinner } from './world/acts/dinner';
import { farm } from './world/acts/farm';
import { filmset } from './world/acts/filmset';
import { library } from './world/acts/library';
import { yard } from './world/acts/yard';
import { PIECES, FAR, fit } from './world/pieces';

const LAND = buildIsland();
const EDITS = {
  // The jet has no part in the story, so its stand goes back to grass.
  raid: (fill) => { fill('air', 13, 8, -21, 23, 15, -15); fill('grass', 14, 7, -21, 23, 7, -17); fill('air', 1, 8, -10, 23, 12, -10); fill('grass', 1, 7, -10, 23, 7, -10); fill('tall_grass', 16, 8, -19, 16, 8, -19); fill('tall_grass', 20, 8, -18, 20, 8, -18); fill('poppy', 18, 8, -16, 18, 8, -16); fill('oxeye_daisy', 4, 8, -18, 4, 8, -18); fill('tall_grass', 6, 8, -16, 6, 8, -16); fill('cornflower', 14, 8, -20, 14, 8, -20); },
  // The airfield hangs over one corner of the library, and the bridge touches another.
  resumify: (fill) => { fill('air', 2, 5, -10, 7, 15, 0); fill('air', 2, 2, -10, 7, 5, -8); fill('air', -12, 1, -10, -11, 8, -5); fill('grass', -12, 0, -10, -11, 0, -4); },
  'minecraft-agent': (fill) => fill('grass', 7, -2, 15, 8, -2, 23),
};
/** Cuts a slab out of the island: whatever stands on it, one layer of ground, two of dirt. */
function carve(name) {
  const [x0, top, z0, x1, , z1] = PIECES[name].box, g = new Grid();
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    for (let y = top + 1; y < top + 16; y++) { const b = LAND.get(x, y, z); if (b) g.set(x, y, z, b); }
    const ground = LAND.get(x, top, z);
    g.set(x, top, z, ground && BLOCKS[ground].name !== 'water' ? ground : ground || id('grass'));
    for (let y = top - 1; y >= top - (PIECES[name].deep ?? 1); y--) g.set(x, y, z, id('dirt'));
  }
  EDITS[name]?.((block, a, b, c, d, e, f) => { for (let x = a; x <= d; x++) for (let y = b; y <= e; y++) for (let z = c; z <= f; z++) g.set(x, y, z, id(block)); });
  return g;
}

const ACTS = { raid: [airfield, 5.4], resumify: [library, 6.4 * 3 + 4.4], govtech: [yard, 2.8 * 16 + 2.4], bifrost: [filmset, 4.4 * 5 + 1.85], 'minecraft-agent': [farm, 3.4], 'nus-college-club': [dinner, 2.7 * 14 + 2.4] };

/** On their own under a picture, some of these need a few more words. */
const PLAIN = {
  raid: (t) => `“${t}”`,
  govtech: (t) => (t.startsWith('creeper') ? 'Creeper. Not on the list' : `Spotted a ${t}`),
  bifrost: (t, tone) => `${tone === 'yellow' ? 'Added' : 'Missing'}: ${t.replace(/^The /, 'the ')}`,
  'minecraft-agent': (t) => t[0].toUpperCase() + t.slice(1),
};
class Pieces extends World {
  states = new Map();
  fades = false;
  rehearsed = true;
  show(name) {
    if (this.now) Object.assign(this.now, { clock: this.clock, spin: this.spin, tilt: this.tilt, swaying: this.swaying });
    let s = this.states.get(name);
    if (!s) this.states.set(name, s = { name, grid: carve(name), act: ACTS[name][0], t: ACTS[name][1], fit: fit(PIECES[name]), clock: 0, spin: 0, tilt: 0, swaying: true });
    this.now = s; this.grid = s.grid; this.particles = []; this.exposure = null; this.clouds.count = 0; this.said = undefined;
    Object.assign(this, { clock: s.clock, spin: s.spin, tilt: s.tilt, swaying: s.swaying });
    for (let i = 0; i < this.chunks.length; i++) this.grid.dirty.add(i);
    this.remesh(true);
    this.camera = { target: s.fit.target, distance: 40 };
    // Take the pictures that would already be on the wall.
    if (s.act.rehearse && !s.seen) { const t = s.t; for (const at of [1, 2, 3, 4].map((n) => 4.4 * n + 2.05)) { s.t = at; this.perform(0); this.remesh(true); this.entities.pose(this.mobs, () => true); this.aim(1); this.sun = this.shadowSun = sunMatrix(s.fit.target, 17); this.drawShadows(); if (this.exposure) this.develop(); } s.t = t; this.perform(0); this.remesh(true); }
    s.seen = true;
  }
  step(dt) {
    this.clock += dt; this.perform(dt);
    for (const p of this.particles) { p.age += dt; p.v[1] -= p.gravity * dt; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }
  perform(dt) {
    this.mobs = []; this.loose = []; this.sprites = []; this.hitboxes = []; this.signs = []; this.prints = []; this.caption = null;
    const s = this.now; s.t += dt; let line = null;
    s.act.play({
      mob: (name, pose) => this.mobs.push([name, { ...pose, y: pose.y - this.sunk(pose) }]),
      block: (name, x, y, z, size = 1, yaw = 0, glow = false) => this.loose.push({ tile: name, glow, model: [translation(x, y, z), rotateY(yaw), scale(size)].reduce(multiply) }),
      sprite: (name, x, y, z, size) => this.sprites.push({ row: tile(name), p: [x, y, z], size: size / 2 }),
      box: (low, high, color, weight = 1) => this.hitboxes.push({ low, high, color, weight, shown: 1 }),
      emit: (names, p, v, life, size, gravity = 0) => { if (this.particles.length < 500) this.particles.push({ p, v, life, size, gravity, age: 0, tiles: names.map(tile), u: 0, w: 0, span: 1 }); },
      swap: (cell, from, to) => { const now = this.grid.get(...cell); if (now !== id(to) && from.some((n) => id(n) === now)) this.grid.set(...cell, id(to)); },
      snap: (frame, eye, target, sky) => { this.exposure = { frame, eye, target, sky }; },
      picture: (frame, at, size) => this.prints.push({ frame, at, size }),
      crumbs: (cell, block, count) => this.puff(cell, id(block), count),
      tag() {}, caption() {}, tally() {}, watch() {},
      note: (l) => { if (l.text) line = l; },
    }, s.t, dt, true);
    const key = line ? line.text + line.tone : '';
    if (key !== this.said) { this.said = key; this.o.say(line); }
  }
  aim(aspect) {
    const { fit: q, name } = this.now, p = PIECES[name], w = this.o.canvas.clientWidth, h = this.o.canvas.clientHeight;
    const yaw = p.yaw + this.spin + this.sway() * 0.6, pitch = Math.min(1.2, Math.max(0.1, p.pitch + this.tilt));
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    this.eye = q.target.map((t, i) => t + back[i] * FAR);
    const px = this.o.inner() / q.wide, f = (2 * px) / h;
    this.vp = multiply(perspective(2 * Math.atan(1 / f), aspect, 5, 200, (-2 * px * q.midX) / w, (-2 * px * q.midY) / h), view(this.eye, yaw, pitch));
  }
  placeTags() {}
}

const load = async (src) => { const i = Object.assign(new Image(), { src }); await i.decode(); return i; };
/** Starts the scenes. Each slot already holds a picture of its own, which stays wherever this cannot run. */
export async function playScenes() {
  const slots = [...document.querySelectorAll('[data-piece]')]; if (!slots.length) return;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'pc__live' });
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;
  const [tiles, sheet] = await Promise.all([load(TILES_URL), load(MOBS_URL)]);
  let at = null;
  const world = new Pieces(gl, {
    canvas, tags: new Map(), labels: [], caption: null, tally: null, roomy: () => false, reducedMotion: false,
    rig: () => ({ spin: [-0.7, 0.7] }), inner: () => at.clientWidth, onLost: () => { canvas.remove(); at?.classList.remove('is-live'); },
    onWalkChange() {}, onNear() {}, onVisit() {},
    say: (line) => { const el = at?.querySelector('.pc__say'); if (!el) return; el.textContent = line ? (PLAIN[at.dataset.piece]?.(line.text, line.tone) ?? line.text) : ''; el.dataset.tone = line?.tone ?? 'white'; },
  }, tiles, sheet);
  const freeze = () => {
    if (!at) return;
    world.stop(); world.render();
    let last = at.querySelector('.pc__last');
    if (!last) { last = Object.assign(document.createElement('canvas'), { className: 'pc__last' }); at.prepend(last); }
    last.width = canvas.width; last.height = canvas.height; last.getContext('2d').drawImage(canvas, 0, 0);
    at.classList.remove('is-live'); at.classList.add('was-live');
  };
  const to = (slot) => {
    if (slot === at) return;
    freeze(); at = slot;
    if (!slot) return;
    slot.append(canvas); world.show(slot.dataset.piece); world.step(0); world.render();
    slot.classList.add('is-live'); if (!document.hidden) world.start();
  };
  const pick = () => {
    const eye = innerHeight * 0.42; let best = null, near = Infinity;
    for (const s of slots) { const r = s.getBoundingClientRect(), seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (seen < Math.min(r.height, innerHeight) * 0.45) continue; const d = Math.abs((r.top + r.bottom) / 2 - eye); if (d < near) { near = d; best = s; } }
    if (best !== at) { if (best) to(best); else if (at) { const r = at.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) world.stop(); } }
    else if (at && !document.hidden) world.start();
  };
  // Changing over costs a few milliseconds, so it waits for a moment when the page is not being flung.
  let quiet = 0, last = 0;
  const soon = () => { const y = scrollY, slow = Math.abs(y - last) < 14; last = y; clearTimeout(quiet); if (slow) pick(); else quiet = setTimeout(pick, 90); };
  addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon);
  document.addEventListener('visibilitychange', () => (document.hidden ? world.stop() : pick()));
  pick();
}
