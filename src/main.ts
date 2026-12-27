import { burst, palette } from './shards';
import { createBand } from './bands';
import { turnPages } from './book/turn';
import { drawCave } from './ground/cave';
import { setSail } from './ground/sea';
import { CLOSE_UPS, SHOTS, WIDE, type Shot } from './world/island';
import { TILES_URL } from './world/blocks';
import type { Rig, World } from './world/world';

declare global {
  interface Window {
    /** Tells the loading screen that a piece is here. Defined in scripts/loading/loading.js. */
    arrived: (piece: 'script' | 'textures' | 'code' | 'world') => void;
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

// ── Greeting ───────────────────────────────────────────────────────────────
// "Hi" is a single block. Click it and it cracks, bursts, and comes back as a
// different one. It never moves on its own: this is the line people read first.

const CRACK_STEP_MS = 32;

function setupGreeting(): void {
  const word = document.querySelector<HTMLElement>('.brk[data-textures]');
  if (!word) return;
  const stage = word.closest<HTMLElement>('.hero__title')!;
  const load = (src: string) => Object.assign(new Image(), { src });
  const textures = (word.dataset.textures ?? '').split(',').map(load);
  const cracks = (word.dataset.cracks ?? '').split(',').map(load);
  let index = 0;
  let busy = false;

  word.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    if (!reducedMotion) {
      for (const crack of cracks) {
        word.style.setProperty('--crack', `url("${crack.src}")`);
        await new Promise((done) => setTimeout(done, CRACK_STEP_MS));
      }
      const a = word.getBoundingClientRect(), b = stage.getBoundingClientRect();
      burst(stage, { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }, palette(textures[index]));
    }
    index = (index + 1) % textures.length;
    word.style.setProperty('--tex', `url("${textures[index].src}")`);
    word.style.setProperty('--crack', 'none');
    busy = false;
  });
}

// ── Island ─────────────────────────────────────────────────────────────────

const loadAtlas = async () => {
  const atlas = Object.assign(new Image(), { src: TILES_URL });
  await atlas.decode();
  return atlas;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Book beside the picture; otherwise it is below. The same test is in style.css. */
const SIDE_BY_SIDE = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1), (max-height: 540px) and (min-aspect-ratio: 8/5)');

/** Phones have room for one line of writing over the picture; anything larger gets all of it. */
const ROOMY = window.matchMedia('(min-width: 700px) and (min-height: 541px)');

/** Fingers and nothing else: turning a page never moves the scroll position underneath it. */
const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)');

/** How long the camera takes from one scene to the next. */
const FLIGHT_MS = 950;
/** How far into turning a page the next one is what you see. The whole turn is in style.css. */
const HALF_TURN_MS = 320;
/** How far a wheel or trackpad has to push, in pixels, before the page turns. */
const NUDGE = 24;

interface Tour {
  /** What the camera should be looking at. */
  rig: () => Rig;
  visit: (slug: string) => void;
}

/** Flies from scene to scene and turns the book's pages. Works with or without the island. */
function createTour(canvas: HTMLCanvasElement): Tour {
  const journey = $('.journey');
  const words = $('.hero__text');
  const hero = $('.hero');
  const cue = $('.hero .cue');
  const book = $('.book');
  const finale = $('.finale');
  const leaves = Array.from(book.querySelectorAll<HTMLElement>('.leaf'));
  const steps = Array.from(document.querySelectorAll<HTMLElement>('.step'));
  const back = $<HTMLAnchorElement>('.turn--back'), next = $<HTMLAnchorElement>('.turn--next');
  const close = $<HTMLAnchorElement>('.book__close');
  const number = $('.turns__number');
  leaves.forEach((leaf, i) => leaf.style.setProperty('--n', String(i)));
  // Held to the screen the same way as the island, so neither can be there without the other.
  const shelf = Object.assign(document.createElement('section'), { className: 'shelf', ariaLabel: 'Work' });
  $('.tour').removeAttribute('aria-label');
  shelf.append(book);
  journey.append(shelf);

  type View = { shot: Shot; area: Rig['area'] };
  type Stop = View & { at: number; scene: string | null };
  const blend = (a: View, b: View, t: number): View => ({
    shot: {
      target: a.shot.target.map((v, k) => mix(v, b.shot.target[k], t)) as Shot['target'],
      yaw: mix(a.shot.yaw, b.shot.yaw, t), pitch: mix(a.shot.pitch, b.shot.pitch, t),
      size: [mix(a.shot.size[0], b.shot.size[0], t), mix(a.shot.size[1], b.shot.size[1], t)],
    },
    area: { x: mix(a.area.x, b.area.x, t), y: mix(a.area.y, b.area.y, t), w: mix(a.area.w, b.area.w, t), h: mix(a.area.h, b.area.h, t) },
  });
  let stops: Stop[] = [];
  let bookEnds = 0;

  const measure = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    // The canvas can be taller than the screen, behind a phone's address bar.
    const view = hero.offsetHeight;
    const wide = SIDE_BY_SIDE.matches;
    const top = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;
    const wordsEnd = words.offsetTop + words.offsetHeight + (width < 600 ? 6 : 34);
    // On short phones the island keeps its size and runs behind the arrow.
    const gap = Math.max(cue.offsetTop - wordsEnd, width < 600 ? width * 0.56 : 0);
    bookEnds = wide ? book.getBoundingClientRect().right : 0;
    const free = 1 - bookEnds / width;
    const above = view - book.offsetHeight;
    // At the end the island sits above the words that point onward.
    const floor = $('.finale .cue').offsetTop - (finale.offsetHeight - view);
    stops = [
      {
        at: 0, shot: WIDE, scene: null,
        area: wide
          ? { x: 0.69, y: 0.45, w: 0.58, h: 0.79 }
          : { x: 0.5, y: (wordsEnd + gap / 2) / height, w: 0.95, h: gap / height },
      },
      ...steps.map((step): Stop => ({
        at: top(step), shot: (ROOMY.matches ? SHOTS : CLOSE_UPS)[step.id], scene: step.id,
        area: wide ? { x: 1 - free / 2, y: 0.5, w: free * 0.87, h: 0.84 } : { x: 0.5, y: (above * 0.52) / height, w: 0.98, h: (above * 0.94) / height },
      })),
      {
        at: top(finale) + finale.offsetHeight - view, shot: WIDE, scene: null,
        area: { x: 0.5, y: (floor * 0.53) / height, w: 0.94, h: (floor * 0.86) / height },
      },
    ];
  };

  let open = 0, relabel = 0;
  const turnTo = (index: number, flipping: boolean) => {
    if (index === open) return;
    open = index;
    leaves.forEach((leaf, i) => {
      leaf.classList.toggle('is-open', i === open);
      leaf.classList.toggle('is-turned', i < open);
    });
    const name = (i: number) => leaves[i].dataset.tagName!;
    back.hash = open ? steps[open - 1].id : 'top';
    back.ariaLabel = open ? `Back: ${name(open - 1)}` : 'Back to start';
    const last = open === leaves.length - 1;
    next.hash = last ? 'island' : steps[open + 1].id;
    // The links work at once, but the writing waits until the old page has mostly gone.
    clearTimeout(relabel);
    relabel = window.setTimeout(() => {
      number.textContent = `${open + 1} of ${leaves.length}`;
      next.firstElementChild!.textContent = last ? 'Finish tour' : `Next: ${name(open + 1)}`;
    }, flipping && !reducedMotion ? HALF_TURN_MS : 0);
  };

  const announce = (scene: string | null, ending: boolean) => {
    const reading = !!stops.find((s) => s.scene && s.scene === journey.dataset.at);
    journey.dataset.at = scene ?? 'surface';
    journey.classList.toggle('is-ending', ending);
    // The book leaves the screen open at the page it was on.
    if (scene) turnTo(steps.findIndex((s) => s.id === scene), reading);
  };
  // Before measuring: this is what spaces the stops.
  journey.classList.add('is-paged');
  measure();
  const pager = createPager(journey, book, () => stops, blend, announce);
  pager.follow();
  const remeasure = () => { measure(); pager.hold(); };
  new ResizeObserver(remeasure).observe(document.body);
  void document.fonts.ready.then(remeasure);
  window.addEventListener('scroll', pager.follow, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (journey.dataset.at === 'surface' || journey.classList.contains('is-walking') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowRight') next.click();
    if (e.key === 'ArrowLeft') back.click();
    if (e.key === 'Escape') close.click();
  });

  const rig = (): Rig => {
    const { view, at } = pager.now();
    const { scene } = stops[at];
    // Beside the opening words a full turn would swing Bifrost over them; at the end there are none.
    const spin: Rig['spin'] = scene ? [-0.5, 0.5] : at === 0 && SIDE_BY_SIDE.matches ? [-1.2, 0.95] : [-Infinity, Infinity];
    return { ...view, scene, finale: at === stops.length - 1, bookEnds, spin };
  };
  return { rig, visit: pager.visit };
}

interface Pager<V> {
  now: () => { view: V; at: number };
  visit: (slug: string) => void;
  /** Catches up with scrolling that did not come from here, such as the scrollbar. */
  follow: () => void;
  /** Keeps its place when the layout changes underneath, as when a tablet is turned. */
  hold: () => void;
}

/**
 * One swipe, one page, whether by finger, trackpad, wheel or key. Resting between two
 * pages is not possible: a swipe picks the next stop, and everything on screen plays its
 * way there in its own time.
 */
function createPager<V, S extends V & { at: number; scene: string | null }>(
  journey: HTMLElement, book: HTMLElement, stops: () => S[], blend: (a: V, b: V, t: number) => V,
  announce: (scene: string | null, ending: boolean) => void,
): Pager<V> {
  const last = () => stops().length - 1;
  const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
  let at = 0, origin: V = stops()[0], began = -Infinity;
  /** True while the page is on its way somewhere we sent it. */
  let sent = false, fingers = 0, quiet = 0;

  const view = () => {
    const t = reducedMotion ? 1 : Math.min(1, (performance.now() - began) / FLIGHT_MS);
    return blend(origin, stops()[at], inOut(t));
  };
  const show = (k: number) => {
    if (k !== at) { origin = view(); began = performance.now(); at = k; }
    announce(stops()[at].scene, at === last());
  };
  /** Where the page scrolls to for a stop. With touch, anywhere along the tour will do for any scene. */
  const place = (k: number) => {
    const all = stops();
    if (!TOUCH.matches || !all[k].scene) return all[k].at;
    return Math.min(all[last() - 1].at, Math.max(all[1].at, window.scrollY));
  };
  const nearest = () => {
    const y = window.scrollY, all = stops();
    const near = all.reduce((best, s, k) => (Math.abs(s.at - y) < Math.abs(all[best].at - y) ? k : best), 0);
    if (!TOUCH.matches || !all[near].scene) return near;
    // Scrolling by hand gets into the book at either end, and does not turn its pages.
    return all[at].scene ? at : at === 0 ? 1 : last() - 1;
  };
  const past = () => window.scrollY > stops()[last()].at + 2;
  const off = () => window.scrollY < stops()[last()].at - 2 && Math.abs(window.scrollY - place(at)) > 2;
  const rest = (ms: number) => {
    clearTimeout(quiet);
    quiet = window.setTimeout(() => {
      if (fingers) return;
      sent = false;
      if (off()) go(at);
    }, ms);
  };
  const go = (k: number) => {
    const to = Math.min(last(), Math.max(0, k)), from = at;
    show(to);
    sent = true;
    // Between two pages of the book nothing on the page itself moves, so there is nothing to scroll past.
    const still = !!stops()[from].scene && !!stops()[to].scene, top = place(to);
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: still || reducedMotion ? 'instant' : 'smooth' });
    rest(500);
  };
  const leave = (id: string) => {
    show(last());
    sent = true;
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' });
    rest(500);
  };

  let touch: { x: number; y: number; inBook: boolean; state: 'new' | 'ours' | 'native' | 'done' } | null = null;
  journey.addEventListener('touchstart', (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    touch = e.touches.length === 1 ? { x, y, inBook: book.contains(e.target as Node), state: 'new' } : null;
  }, { passive: true });
  journey.addEventListener('touchmove', (e) => {
    if (!touch || touch.state === 'native' || e.touches.length > 1) return;
    const dx = e.touches[0].clientX - touch.x, dy = e.touches[0].clientY - touch.y;
    const upright = Math.abs(dy) >= Math.abs(dx);
    if (touch.state === 'new') {
      // Off either end of the tour the browser scrolls as usual: down to the school, or up to refresh.
      const off = upright && ((at === last() && dy < 0) || (at === 0 && dy > 0));
      // In the book every swipe is a page, even one the browser has begun to scroll with.
      touch.state = past() || off || (!e.cancelable && !stops()[at].scene) ? 'native' : 'ours';
      if (touch.state === 'native') return;
    }
    if (e.cancelable) e.preventDefault();
    if (touch.state === 'done') return;
    if (upright && Math.abs(dy) > 26) {
      touch.state = 'done';
      if (dy > 0) go(at - 1);
      else if (at < last()) go(at + 1);
      else leave('school');
    } else if (!upright && Math.abs(dx) > 32 && touch.inBook) {
      touch.state = 'done';
      if (dx < 0) go(at + 1);
      else go(at - 1);
    }
  }, { passive: false });
  const count = (e: TouchEvent) => { fingers = e.touches.length; if (!fingers) rest(sent ? 500 : 160); };
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(type, count, { passive: true });

  // A wheel or trackpad. One swipe on a trackpad goes on sending for a second after the
  // fingers lift, fading as it goes, and a flick of a wheel is several notches; each is one
  // page. The next one counts once there has been a pause, the push grows again, or the
  // wheel is still being turned after the page has settled.
  const push = { when: -Infinity, went: -Infinity, size: 0, way: 0, sum: 0, more: 0, spent: false };
  const wheeling = () => performance.now() - push.when < 250;
  /** Down in the school. Scrolling back up out of it stops at the island first, like any other page. */
  let below = false;
  const dock = () => {
    below = false;
    show(last());
    push.spent = true;
    push.went = performance.now();
  };
  // Once a scroll has begun, some browsers will not let it be stopped, only undone.
  let loose = false;
  const pin = () => {
    const top = place(at);
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' });
  };
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || journey.classList.contains('is-walking') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const now = performance.now(), way = Math.sign(e.deltaY);
    const size = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? window.innerHeight : 1);
    const since = now - push.went;
    const paused = now - push.when > 200;
    // Still pushing as hard as before, once the page has settled. A fading swipe never does.
    if (since > FLIGHT_MS && size >= push.size && size > 5) push.more += size;
    const again = (paused && since > 450) || (size > push.size * 1.4 + 6 && since > 450) || push.more > 60;
    if (way !== push.way || again) { push.sum = push.more = 0; push.spent = false; }
    push.when = now; push.size = size; push.way = way;
    loose = false;
    if (below && !past() && way < 0) dock();
    // Below the tour, and off either end of it, the browser scrolls as usual.
    if (past() || (!push.spent && (way > 0 ? at === last() : at === 0))) return;
    if (e.cancelable) e.preventDefault();
    else loose = true;
    push.sum += size;
    // A brush of the trackpad is not a swipe.
    if (push.spent || push.sum < NUDGE) return;
    push.spent = true;
    push.went = now;
    go(at + way);
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || journey.classList.contains('is-walking') || past()) return;
    if (e.key === ' ' && (e.target as Element).closest('button')) return;
    const way = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1
      : e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0;
    if (!way || (way > 0 ? at === last() : at === 0)) return;
    e.preventDefault();
    if (!e.repeat) go(at + way);
  });

  journey.addEventListener('click', (e) => {
    const link = (e.target as Element).closest('a');
    // Compared in full: an arrow whose hash has been changed no longer has just "#..." for its href.
    if (!link?.hash || link.href.split('#')[0] !== location.href.split('#')[0]) return;
    e.preventDefault();
    const id = link.hash.slice(1);
    const k = id === 'top' ? 0 : id === 'island' ? last() : id === 'work' ? 1 : stops().findIndex((s) => s.scene === id);
    if (k >= 0) go(k);
    else leave(id);
  });

  // A link such as /#govtech opens the book at that page.
  const asked = stops().findIndex((s) => s.scene && `#${s.scene}` === location.hash);
  if (asked > 0) {
    show(asked);
    began = -Infinity;
    window.scrollTo({ top: stops()[asked].at, behavior: 'instant' });
  }
  return {
    visit: (slug) => {
      const k = stops().findIndex((s) => s.scene === slug);
      if (k > 0) go(k);
    },
    now: () => ({ view: view(), at }),
    follow: () => {
      if (past()) below = true;
      else if (below && !sent && wheeling()) { dock(); loose = true; }
      else below = false;
      if (loose && wheeling()) pin();
      if (!sent) show(nearest());
      rest(160);
    },
    hold: () => {
      if (!sent && off()) window.scrollTo({ top: place(at), behavior: 'instant' });
    },
  };
}

async function setupIsland({ rig, visit }: Tour): Promise<void> {
  const journey = $('.journey');
  const canvas = $<HTMLCanvasElement>('.stage__world');
  const controls = $('.controls');
  const hint = $('.walk-hint');
  const tags = new Map(Array.from(journey.querySelectorAll<HTMLElement>('[data-tag]'), (el) => [el.dataset.tag!, el]));

  // Stands in for the island wherever it cannot run.
  const showPicture = () => {
    journey.classList.remove('has-world');
    journey.classList.add('no-world');
    controls.hidden = true;
  };

  controls.hidden = false;
  const { createWorld } = await worldCode;
  const world: World | null = await createWorld({
    canvas,
    tags,
    labels: Array.from(journey.querySelectorAll<HTMLElement>('.sign')),
    caption: $('.caption'),
    tally: $('.tally'),
    roomy: () => ROOMY.matches,
    reducedMotion,
    rig,
    onWalkChange: (walking) => {
      journey.classList.toggle('is-walking', walking);
      hint.textContent = walking ? 'WASD to move, Space to jump, Esc to leave' : '';
    },
    onNear: (slug) => {
      if (slug) hint.textContent = `Press E to read about ${tags.get(slug)!.textContent}`;
      else if (journey.classList.contains('is-walking')) hint.textContent = 'Walk up to a building to read about it. Esc to leave';
    },
    // The page is hidden until the pointer is released, so wait for that before scrolling.
    onVisit: (slug) => document.addEventListener('pointerlockchange', () => visit(slug), { once: true }),
    onLost: showPicture,
  });
  if (!world) return showPicture();

  const walk = $<HTMLButtonElement>('[data-walk]');
  walk.hidden = !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  walk.addEventListener('click', () => {
    walk.blur();
    world.walk();
  });
  journey.classList.add('has-world');

  // Draw only while the island is on screen and the tab is in front.
  let visible = true;
  const sync = () => (visible && !document.hidden ? world.start() : world.stop());
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();
  // Let it draw once before anyone sees it.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}

window.arrived('script');
// Asked for now, not once the textures are in, so the two arrive together.
const worldCode = import('./world/world');
worldCode.then(() => window.arrived('code'), () => {});
setupGreeting();
const tour = createTour($<HTMLCanvasElement>('.stage__world'));
turnPages();
// Neither is needed to read the page, which is plain and dark without them.
for (const scenery of [drawCave, setSail]) scenery().catch((error: unknown) => console.warn('Some scenery is missing.', error));
void loadAtlas().then((atlas) => {
  window.arrived('textures');
  document.querySelectorAll<HTMLCanvasElement>('.band').forEach((band) => createBand(band, atlas));
  return setupIsland(tour);
}).catch((error) => console.warn('The island could not start; the page works without it.', error)).finally(() => window.arrived('world'));
