// How a page of the book turns. Its styles are in turn.css.
// The page is cut into strips, each hinged to the last, so it bends as it lifts, swings out over the fold on the left
// and goes round behind the book, like a journal folded back on itself. The creases fan out from one point under the spine: the curled
// corner leads, the bound edge stays put, and each strip only ever turns about that point, so one set of poses fits every size of book.
const W = 120, H = 164; // the page, in the game's own pixels
const POINT = 760; // how far below the page the creases meet
const EYE = 950; // how far away you are

export function turnPages() {
  const book = document.querySelector('.book'), journey = document.querySelector('.journey'), turns = book.querySelector('.turns');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!Element.prototype.animate) return;
  const leaves = [...book.querySelectorAll('.leaf')];
  // While one turns, every page carries its own number, so that it leaves and arrives with the page.
  leaves.forEach((leaf, i) => {
    const number = turns.querySelector('.turns__page').cloneNode(true);
    number.lastElementChild.className = '';
    number.lastElementChild.textContent = `${i + 1} of ${leaves.length}`;
    number.removeAttribute('aria-live');
    number.ariaHidden = 'true';
    leaf.append(number);
  });

  // Tangent angles sampled across the width from the bound edge to the tip.
  // The loose corner lifts first. As the roll tightens, use twice as many
  // control points near the cord. The last tangent points down behind the book.
  const poses = [
    [0, 0, 0, 0, 0],
    [0, 0, 0, 12, 50],
    [0, 0, 7, 35, 85],
    [0, 0, 15, 55, 110],
    [0, 2, 26, 76, 134],
    [0, 7, 46, 98, 160],
    [0, 12, 73, 127, 187],
    [0, 26, 110, 165, 219],
    [0, 51, 155, 213, 252],
    [0, 84, 194, 249, 270],
    [0, 123, 231, 268, 270],
    [8, 102, 189, 239, 268, 270, 270, 270, 270],
    [24, 158, 230, 267, 270, 270, 270, 270, 270],
    [62, 208, 260, 270, 270, 270, 270, 270, 270],
    [126, 242, 270, 270, 270, 270, 270, 270, 270],
    [176, 264, 270, 270, 270, 270, 270, 270, 270],
    [224, 270, 270, 270, 270, 270, 270, 270, 270],
    [257, 270, 270, 270, 270, 270, 270, 270, 270],
    [270, 270, 270, 270, 270, 270, 270, 270, 270]
  ];
  const STRIPS = 16, POSES = 60;
  const TIMING = { duration: 780, fill: 'both' };
  const limit = v => Math.min(1, Math.max(0, v));
  const sample = (row, at) => {
    const u = at * (row.length - 1), i = Math.min(row.length - 2, Math.floor(u));
    return row[i] + (row[i + 1] - row[i]) * (u - i);
  };
  const tracks = Array.from({ length: STRIPS }, (_, i) =>
    poses.map(row => sample(row, (i + .5) / STRIPS) * Math.PI / 180));
  // Give the printed side most of the time. The curl accelerates into the spine.
  const phase = t => sample([0, 2.4, 4.7, 6.6, 8.9, 12.6, 18], t) / (poses.length - 1);
  /** A turn by `a` about the crease that crosses the foot of the page at `x`. */
  const crease = (x, a) => {
    const l = Math.hypot(x, POINT), i = x / l, j = -POINT / l, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
    return [c + i * i * k, i * j * k, j * s, i * j * k, c + j * j * k, -i * s, -j * s, i * s, c];
  };
  const times = (a, b) => a.map((_, n) => { const r = n - (n % 3), c = n % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]; });
  const strips = Array.from({ length: STRIPS }, (_, i) => ({ foot: (i * W) / STRIPS, angles: tracks[i], turn: [], shade: [], seen: 1, edge: 1 }));
  const shadow = [], strength = [];
  for (let n = 0; n <= POSES; n++) {
    let R = [1, 0, 0, 0, 1, 0, 0, 0, 1], before = 0;
    const t = phase(n / POSES);
    const wrap = limit((t * 18 - 10) / 5);
    // Hand the last eleven pixels of paper over the stationary roll.
    const slide = -11 * wrap * wrap * (3 - 2 * wrap);
    let reach = 0, rise = 0;
    for (const s of strips) {
      const a = sample(s.angles, t);
      R = times(R, crease(s.foot, a - before));
      before = a;
      s.turn.push(`translateX(calc(${slide}*var(--u))) translateY(calc(${-(POINT + H / 2)}*var(--u))) perspective(calc(${EYE}*var(--u))) translateY(calc(${POINT + H / 2}*var(--u))) matrix3d(${[R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, 0, 0, 0, 1].map((v) => +v.toFixed(5))})`);
      const face = [R[2], R[5], R[8]], seen = EYE * face[2] - (POINT + H / 2) * face[1], front = seen > 0 && s.seen > 0;
      // The moments it is edge on, and its other side takes over.
      if (!front && s.seen > 0) s.edge = (n - 1 + s.seen / (s.seen - seen)) / POSES;
      s.seen = front ? seen : 0;
      // Warm reflected light on the underside, darkening again in the gutter.
      const edgeOn = 1 - Math.min(1, Math.abs(face[2]));
      s.shade.push(front ? .30 * edgeOn ** 1.5 : .03 + .37 * edgeOn ** 1.25 + .33 * wrap);
      const foot = s.foot + W / STRIPS;
      const x = R[0] * foot - R[1] * POINT, z = R[6] * foot - R[7] * POINT;
      if (z >= 0) reach = Math.max(reach, (x + z * .52) * EYE / (EYE - z));
      rise = Math.max(rise, z);
    }
    shadow.push(`translateX(calc(${reach * 1.07 + slide}*var(--u))) rotate(${Math.atan(reach / POINT)}rad)`);
    strength.push(limit(rise / 24) * (1 - wrap));
  }

  // Both strips at each hinge use the same sequence of light values.
  const hinges = Array.from({ length: STRIPS + 1 }, (_, i) => {
    const left = strips[Math.max(0, i - 1)].shade;
    const right = strips[Math.min(i, STRIPS - 1)].shade;
    return left.map((v, n) => (v + right[n]) / 2);
  });
  const div = (name, ...inside) => { const el = document.createElement('div'); el.className = name; el.append(...inside); return el; };
  // Cut on the inside: cut and fade the same element and the browser needs a mask for every one.
  const side = (name, ...inside) => div(`sheet__${name}`, div('sheet__cut', ...inside));
  const lift = (page, way) => {
    const face = div('sheet__page', leaves[page].cloneNode(true), turns.cloneNode(true));
    face.querySelector('.turns > .turns__page').remove();
    if (!page) face.querySelector('.turn--back').remove();
    for (const arrow of face.querySelectorAll('.turn')) {
      const real = turns.querySelector(`.${arrow.classList[1]}`);
      arrow.replaceChildren();
      arrow.removeAttribute('href');
      arrow.classList.toggle('is-lit', real.matches(':hover, :focus-visible'));
    }
    const sheet = div('sheet'), moves = [];
    const play = (el, frames) => moves.push(el.animate(frames, { ...TIMING, direction: way > 0 ? 'normal' : 'reverse' }));
    sheet.ariaHidden = 'true';
    sheet.inert = true;
    sheet.style.setProperty('--n', page);
    const cast = div('sheet__cast'), floor = div('sheet__floor', cast);
    play(cast, { transform: shadow, opacity: strength });
    const spread = (H + POINT) / POINT; // the creases are this much further apart at the top of the page
    sheet.append(floor, ...strips.map((s, i) => {
      const last = i === STRIPS - 1;
      // Each strip starts a little early, over the end of the one before, so that no light shows between them.
      // Its shade runs on a little, under the next one, or the fold would have a pale line down it.
      const from = Math.max(0, s.foot - 0.35), next = last ? 9 * W : s.foot + W / STRIPS, wide = Math.min(W, (next + 0.35) * spread) - from;
      const cut = (to) => `polygon(${[[from * spread, 0], [to * spread, 0], [to, 100], [from, 100]].map(([x, y]) => `${(((x - from) / wide) * 100).toFixed(3)}% ${y}%`)})`;
      const left = div('ramp'), right = div('ramp');
      const strip = div('sheet__strip', side('blank'), side('print', last ? face : face.cloneNode(true)), side('shade', left, right));
      strip.style.cssText = `--from:${from};--wide:${wide};--cut:${cut(next)}`;
      strip.lastChild.style.setProperty('--cut', cut(next + 0.35));
      play(strip, { transform: s.turn });
      // Hide the ink as soon as the strip goes edge-on. Only paper shows in the return curl.
      play(strip.children[1], [{ opacity: 1, offset: s.edge }, { opacity: 0, offset: s.edge }, { opacity: 0 }]);
      strip.style.setProperty('--start', Math.atan(s.foot / POINT) + 'rad');
      strip.style.setProperty('--end', Math.atan((s.foot + W / STRIPS) / POINT) + 'rad');
      play(left, { opacity: hinges[i] });
      play(right, { opacity: hinges[i + 1] });
      return strip;
    }));
    book.append(sheet); // last, so that anything looking for a page or an arrow finds the real one first
    moves[0].onfinish = () => {
      if (air.get(page)?.sheet === sheet && moves[0].playState === 'finished') land(page);
    };
    return { sheet, moves, way, over: page };
  };

  const air = new Map(); // the pages between one side and the other, by page
  /** While a page is on its way back, the one it will cover is still the one to see. */
  const settle = () => {
    const under = Math.max(-1, ...[...air.values()].map((s) => (s.way < 0 ? s.over : -1)));
    leaves.forEach((leaf, i) => leaf.classList.toggle('is-beneath', i === under));
    book.classList.toggle('is-turning', air.size > 0);
  };
  const land = (page) => {
    const { sheet, moves } = air.get(page);
    moves[0].onfinish = null;
    moves.forEach((move) => move.cancel());
    sheet.remove();
    air.delete(page);
    settle();
  };
  const turn = (from, to) => {
    if (motion.matches) return;
    const page = Math.min(from, to), way = to > from ? 1 : -1;
    if (!air.has(page)) air.set(page, lift(page, way));
    const s = air.get(page);
    // Changed your mind half way: the page goes back the way it came.
    if (s.way !== way) s.moves.forEach((m) => m.reverse());
    s.way = way;
    s.over = Math.max(from, to);
    if (air.size > 3) land(air.keys().next().value);
    settle();
  };
  // The first turn makes the browser prepare its drawing, which takes a tenth of a second. Do that once, all but invisibly,
  // while the opening is still settling, so the first real turn is as smooth as the rest.
  const rehearse = () => {
    if (motion.matches || air.size || !book.offsetWidth) return;
    const { sheet, moves } = lift(0, 1), stage = div('rehearsal', sheet);
    moves[0].onfinish = null;
    moves.forEach((move) => { move.pause(); move.currentTime = TIMING.duration * 0.3; });
    document.body.append(stage);
    let frames = 0;
    const step = () => {
      if (++frames === 3) moves.forEach((move) => { move.currentTime = TIMING.duration * 0.7; });
      if (frames < 6) return requestAnimationFrame(step);
      moves.forEach((move) => move.cancel());
      stage.remove();
    };
    requestAnimationFrame(step);
  };
  const ready = () => setTimeout(rehearse, 600);
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
  // However the turn was asked for, it shows up here: the scene on the island and the page of the book go together.
  const place = (scene) => leaves.findIndex((leaf) => leaf.dataset.scene === scene);
  motion.addEventListener('change', () => {
    if (motion.matches) for (const page of air.keys()) land(page);
  });
  new MutationObserver(([first]) => {
    const from = place(first.oldValue), to = place(journey.dataset.at);
    if (from >= 0 && to >= 0 && from !== to) turn(from, to);
  }).observe(journey, { attributeFilter: ['data-at'], attributeOldValue: true });
}
