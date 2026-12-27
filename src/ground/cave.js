// The cave round School, Research and Competitions: a dim back wall behind the words, uneven rock down the sides where the
// margins allow, and torches by the headings. It is drawn once, one canvas pixel to a texture pixel, and scrolls with the page.
import { noise } from '../world/grid';
import id from './cave-tiles.json';

export async function drawCave() {
const ground = document.querySelector('.ground'), body = ground.querySelector('.ground__body'), band = ground.querySelector('.band');
const load = async (src) => { const i = Object.assign(new Image(), { src }); await i.decode(); return i; };
const sheet = await load('/cave.png');
const tiles = (() => { const c = new OffscreenCanvas(16, sheet.height).getContext('2d'); c.drawImage(sheet, 0, 0); return c.getImageData(0, 0, 16, sheet.height).data; })();
const make = (name) => { const c = document.createElement('canvas'); c.className = name; c.ariaHidden = 'true'; return c; };
// The upper canvas has the torches at their brightest; it fades in and out over the lower one, which is the flicker.
const low = make('cavern__wall'), high = make('cavern__wall cavern__flare'), motes = document.createElement('div');
motes.className = 'cavern__motes'; motes.ariaHidden = 'true'; ground.prepend(low, high, motes);

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
const smooth = (x, y, k) => { const a = Math.floor(x), b = Math.floor(y), s = ease(x - a), t = ease(y - b); return mix(mix(noise(a, b, k), noise(a + 1, b, k), s), mix(noise(a, b + 1, k), noise(a + 1, b + 1, k), s), t); };
const LIGHTS = { torch: [[1, .56, .24], 1.5, 8.5], berry: [[1, .6, .2], .42, 3], crystal: [[.62, .42, 1], .4, 3.4], lichen: [[.45, .85, .72], .16, 2] };
let job = 0, was = '';

function plan() {
  const size = parseFloat(getComputedStyle(band).getPropertyValue('--tile')), box = ground.getBoundingClientRect(), W = Math.ceil(box.width / size), H = Math.round(box.height / size);
  const at = (el) => { const r = el.getBoundingClientRect(); return [(r.left - box.left) / size, (r.top - box.top) / size, (r.right - box.left) / size, (r.bottom - box.top) / size]; };
  const pad = parseFloat(getComputedStyle(body).paddingLeft), [bl, , br] = at(body), left = Math.floor(bl + (pad - 20) / size), right = Math.ceil(br - (pad - 20) / size);
  const roof = Math.round(band.getBoundingClientRect().height / size), solid = new Map(), things = [], lamps = [], key = (x, y) => y * W + x, has = (x, y) => solid.has(key(x, y)), taken = new Set();
  // What the last row of the ground above hangs down to, column by column.
  const seen = band.getContext('2d').getImageData(0, 0, band.width, band.height).data, hangs = (x, y) => y >= 0 && y < roof && x * 16 + 8 < band.width && seen[((y * 16 + 8) * band.width + x * 16 + 8) * 4 + 3] > 0;
  const rock = (x, y) => { const n = smooth(x / 3.1, y / 2.7, 4), g = noise(x, y, 6), deep = y / H; return g < .02 ? (deep < .5 ? 'deepslate_iron_ore' : 'deepslate_redstone_ore') : g < .03 ? 'deepslate_diamond_ore' : n > .7 ? 'tuff' : n < .26 && deep < .6 ? 'dripstone_block' : g > .86 ? 'cobbled_deepslate' : 'deepslate'; };
  const put = (x, y, name) => solid.set(key(x, y), name ?? rock(x, y));
  for (let y = roof - 2; y < H; y++) for (const side of [0, 1]) {
    const room = side ? W - right : left; if (room < 1) continue;
    const wave = smooth(y / 3.4, side * 9 + .5, 11) * .75 + noise(y, side, 12) * .25, floor = clamp((y - H + 4) / 3), deep = Math.round(room * clamp(.2 + wave * .75 + floor * .3));
    for (let i = 0; i < deep; i++) put(side ? W - 1 - i : i, y);
  }
  const words = [...body.querySelectorAll('h2,h3,.school__degree,.school__score,.awards li,.row__detail,.row__date')].flatMap((el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((q) => q.width > 2).map((q) => at({ getBoundingClientRect: () => q })); });
  // An uneven floor, and no holes one block big: those look like boxes, not like rock.
  for (let x = 0; x < W; x++) if (smooth(x / 2.4, 3.5, 61) > .5) put(x, H - 1);
  for (let pass = 0; pass < 3; pass++) for (let y = roof; y < H - 1; y++) for (let x = 0; x < W; x++) if ((x < left || x >= right) && !has(x, y) && (x === 0 || has(x - 1, y)) + (x === W - 1 || has(x + 1, y)) + has(x, y - 1) + has(x, y + 1) > 2) put(x, y);
  // Few lights, about one torch to a screen, so the dark between them counts: on a ledge in the margin, or on the bare wall to the right where there is no margin.
  const marks = [...ground.querySelectorAll('.ground__title,.group__title')].map((h) => at(h));
  const level = (q) => Math.round((q[1] + q[3]) / 2 - .5), spots = [{ y: level(marks[0]), side: 1 }];
  if (W - right < 2) { const dates = [...ground.querySelectorAll('.row__date')].map(at); spots.push({ y: level(marks[1]), side: 1 }); if (dates[5]) spots.push({ y: level(dates[5]), side: 1 }); }
  else spots.push({ y: level(marks.at(-1)) + 1, side: 0 });
  for (const { y, side } of spots) {
    const room = side ? W - right : left; let x;
    if (room >= 2) { x = side ? right : left - 1; if (room > 4) x += side ? 1 : -1; for (let k = x; side ? k < W : k >= 0; k += side ? 1 : -1) { if (!has(k, y + 1)) put(k, y + 1); if (Math.abs(k - x) < 2) for (const u of [0, 1, 2]) solid.delete(key(k, y - u)); } }
    else { x = W - 2; if (words.some((q) => q[2] > x - .6 && q[0] < x + 1.6 && q[3] > y - .1 && q[1] < y + 1.1)) continue; }
    for (const u of [0, 1, 2]) taken.add(key(x, y - u)); things.push({ name: 'torch', x, y }); lamps.push({ kind: 'torch', x: x + .5, y: y + .36 });
  }
  const free = (x, y) => x >= 0 && x < W && y < H && !has(x, y) && !taken.has(key(x, y)) && !hangs(x, y), margin = (x) => x < left || x >= right, top = marks[0][1] - .4;
  const vine = (x, y, long) => { for (let i = 0; i < long; i++) { if (!free(x, y + i) || (!margin(x) && y + i + 1 > top)) break; const end = i === long - 1 || !free(x, y + i + 1) || (!margin(x) && y + i + 2 > top), lit = noise(x, y + i, 21) < .2; things.push({ name: `cave_vines${end ? '' : '_plant'}${lit ? '_lit' : ''}`, x, y: y + i }); taken.add(key(x, y + i)); if (lit) lamps.push({ kind: 'berry', x: x + .5, y: y + i + .6 }); if (end) break; } };
  for (let x = 0; x < W; x++) for (let y = roof - 2; y < H; y++) {
    const n = noise(x, y, 31), over = has(x, y - 1) || hangs(x, y - 1), under = has(x, y + 1) || y === H - 1;
    if (!free(x, y) || (!margin(x) && y + 1 > top && y < H - 1)) continue;
    if (over && n < .2) vine(x, y, 1 + Math.floor(noise(x, y, 32) * 4));
    else if (over && n < .5) { const long = noise(x, y, 33) < .4 && free(x, y + 1) && (margin(x) || y + 2 < top); things.push(...(long ? [{ name: 'pointed_dripstone_down_frustum', x, y }, { name: 'pointed_dripstone_down_tip', x, y: y + 1, drip: 1 }] : [{ name: 'pointed_dripstone_down_tip', x, y, drip: n < .4 }])); taken.add(key(x, y)); if (long) taken.add(key(x, y + 1)); }
    else if (over && n < .6 && y < roof + 3) { things.push({ name: 'hanging_roots', x, y }); taken.add(key(x, y)); }
    else if (under && margin(x)) {
      if (y < H - 1 && smooth(x / 4, y / 4, 8) > .4) solid.set(key(x, y + 1), 'moss_block');
      const what = n > .94 ? 'amethyst_cluster' : n > .7 ? 'pointed_dripstone_up_tip' : null;
      if (what) { things.push({ name: what, x, y }); taken.add(key(x, y)); if (what === 'amethyst_cluster') lamps.push({ kind: 'crystal', x: x + .5, y: y + .5 }); }
    } else if (margin(x) && n > .985) { things.push({ name: 'glow_lichen', x, y, flat: 1 }); lamps.push({ kind: 'lichen', x: x + .5, y: y + .5 }); }
  }
    return { size, W, H, solid, has, things, lamps, words };
}

const lum = (o) => (tiles[o] * .3 + tiles[o + 1] * .59 + tiles[o + 2] * .11) / 255;
function draw() {
  const p = plan(), { W, H, solid, has, things, lamps, words, size } = p, w = W * 16, h = H * 16, turn = ++job;
  const now = [low, high].map((c) => { const next = new OffscreenCanvas(w, h).getContext('2d'); return { c, next }; });
  const flat = new Map(), props = new Map(); for (const t of things) (t.flat ? flat : props).set(t.y * W + t.x, id[t.name]);
  const row = (cy) => { // one row of blocks, for both canvases
    const out = now.map(() => new ImageData(w, 16)), near = lamps.map((l) => ({ ...l, tone: LIGHTS[l.kind][0], power: LIGHTS[l.kind][1], reach: LIGHTS[l.kind][2] })).filter((l) => Math.abs(l.y - cy - .5) < l.reach + 1);
    for (let cx = 0; cx < W; cx++) {
      const k = cy * W + cx, front = solid.get(k), base = id[front ?? (smooth(cx / 2.6, cy / 2.3, 41) > .66 ? 'tuff' : noise(cx, cy, 42) < .16 ? 'cobbled_deepslate' : 'deepslate')], prop = props.get(k), stuck = flat.get(k);
      const L = has(cx - 1, cy), R = has(cx + 1, cy), U = has(cx, cy - 1), D = has(cx, cy + 1), few = near.filter((l) => Math.abs(l.x - cx - .5) < l.reach + 1);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
        let o = (base * 16 + j) * 64 + i * 4, own = 0, thing = false;
        for (const extra of [stuck, prop]) if (extra != null) { const q = (extra * 16 + j) * 64 + i * 4; if (tiles[q + 3] > 99) { o = q; thing = true; const m = Math.max(tiles[q], tiles[q + 1], tiles[q + 2]); own = extra === id.torch && j < 9 ? 1 : m > 200 && tiles[q] > tiles[q + 2] * 1.7 ? .85 : extra === id.amethyst_cluster ? .3 : extra === id.glow_lichen ? .25 : 0; } }
        const x = cx + (i + .5) / 16, y = cy + (j + .5) / 16, r0 = tiles[o] / 255 * (front === 'moss_block' && !thing ? .72 : 1), g0 = tiles[o + 1] / 255, b0 = tiles[o + 2] / 255;
        // The texture's own light and dark stand in for its bumps, so a torch picks out the edges that face it.
        const t = base * 16, gx = thing ? 0 : lum((t + j) * 64 + Math.min(15, i + 1) * 4) - lum((t + j) * 64 + Math.max(0, i - 1) * 4), gy = thing ? 0 : lum((t + Math.min(15, j + 1)) * 64 + i * 4) - lum((t + Math.max(0, j - 1)) * 64 + i * 4);
        let shut = 1; // the back wall is darker where rock stands in front of it
        if (front == null && !thing) { const s = (on, d) => { if (on) shut *= 1 - .6 * clamp(1 - d / 13) ** 1.4; }; s(L, i); s(R, 15 - i); s(U, j); s(D, 15 - j); }
        const amb = front != null ? .19 : thing ? .22 : .13; let a = [amb * .88, amb * .95, amb * 1.2], b = [...a];
        for (const l of few) {
          const dx = l.x - x, dy = l.y - y, far = front != null || thing ? .55 : 1.1, d2 = dx * dx + dy * dy, d = Math.sqrt(d2); if (d > l.reach) continue;
          const face = clamp((far - (gx * dx + gy * dy) * 3.2) / Math.sqrt(d2 + far * far) * .75 + .35, .1, 1.5), v = l.power * face * (1 - d / l.reach) ** 2 / (.45 + d2 * .22) * .62;
          const dimmed = l.kind === 'torch' ? .72 : 1; for (let c = 0; c < 3; c++) { a[c] += v * dimmed * l.tone[c]; b[c] += v * l.tone[c]; }
        }
        // Behind the words the wall falls quiet.
        let hush = 0; if (front == null) for (const q of words) { const ex = Math.max(q[0] - x, x - q[2], 0), ey = Math.max(q[1] - y, y - q[3], 0); hush = Math.max(hush, 1 - Math.hypot(ex, ey) / 1.1); } hush = ease(clamp(hush));
        const n = (j * w + cx * 16 + i) * 4; [a, b].forEach((e, z) => { [r0, g0, b0].forEach((v, c) => {
          let u = own ? Math.max(v * own, v * e[c]) : v * e[c] * shut; if (hush) u = mix(u, .036 + u * .3, hush * .8), u = Math.min(u, mix(1, .12, hush)); out[z].data[n + c] = 255 * (1 - Math.exp(-u * 1.45)) * 1.12; }); out[z].data[n + 3] = 255; });
      }
    }
    now.forEach(({ next }, z) => next.putImageData(out[z], 0, cy * 16));
  };
  let y = 0; const go = () => { if (turn !== job) return; const from = performance.now(); while (y < H && performance.now() - from < 9) row(y++);
    if (y < H) return void setTimeout(go); 
    for (const { c, next } of now) { c.width = w; c.height = h; c.style.cssText = `width:${w / 16 * size}px;height:${h / 16 * size}px`; c.getContext('2d').drawImage(next.canvas, 0, 0); }
    const px = size / 16, spark = (t, name, dx, dy, k) => { const s = document.createElement('i'); s.className = name; s.style.cssText = `left:${t.x * size + dx * px}px;top:${t.y * size + dy * px}px;--px:${px}px;animation-delay:${-k}s`; return s; };
    motes.replaceChildren(...things.flatMap((t, i) => t.name === 'torch' ? [spark(t, 'cavern__glow', 8, 6, i * .7), ...[0, 1, 2].map((n) => spark(t, 'cavern__ember', 7 + n % 2, 5, n * 1.3 + i))] : t.drip ? [spark(t, 'cavern__drip', 8, 12, noise(t.x, t.y, 51) * 9)] : []));
    ground.classList.add('is-cavern'); };
  go();
}
const soon = () => { const size = parseFloat(getComputedStyle(band).getPropertyValue('--tile'));
  // The floor ends on a whole block, so it meets the rock below without a cut row.
  body.style.removeProperty('padding-bottom'); const bare = ground.offsetHeight; body.style.setProperty('padding-bottom', `${parseFloat(getComputedStyle(body).paddingBottom) + Math.ceil(bare / size + .6) * size - bare}px`, 'important');
  const now = [ground.offsetWidth, ground.offsetHeight, band.width].join(); if (now === was || !band.width) return; was = now; draw(); };
await document.fonts.ready;
for (let i = 0; i < 100 && !band.style.width; i++) await new Promise((r) => setTimeout(r, 50)); // the grass and stone are drawn first
let wait = 0; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(soon, 120); }).observe(ground); soon();
}
