import './style.css';
import { burst, palette } from './shards';
import { createBand } from './bands';
import { SHOTS, WIDE, type Shot } from './world/island';
import type { Rig, World } from './world/world';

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
  const atlas = Object.assign(new Image(), { src: '/textures/world.png' });
  await atlas.decode();
  return atlas;
};

/** Eases across a gap but holds still at both ends, so each story gets a steady shot. */
const glide = (t: number) => {
  const x = Math.min(1, Math.max(0, (t - 0.18) / 0.64));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Book beside the picture; otherwise it is below. The same test is in style.css. */
const SIDE_BY_SIDE = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1), (max-height: 540px) and (min-aspect-ratio: 8/5)');

interface Tour {
  /** What the camera should be looking at, going by the scroll position. */
  rig: () => Rig;
  visit: (slug: string) => void;
}

/** Turns the book's pages as the page scrolls. Works with or without the island. */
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
  const number = $('.turns__page');
  leaves.forEach((leaf, i) => leaf.style.setProperty('--n', String(i)));

  type Stop = { at: number; shot: Shot; area: Rig['area']; scene: string | null };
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
    const gap = Math.max(cue.offsetTop - wordsEnd, width < 600 ? width * 0.62 : 0);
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
        at: top(step), shot: SHOTS[step.id], scene: step.id,
        area: wide ? { x: 1 - free / 2, y: 0.5, w: free * 0.95, h: 0.88 } : { x: 0.5, y: (above * 0.52) / height, w: 0.98, h: (above * 0.94) / height },
      })),
      {
        at: top(finale) + finale.offsetHeight - view, shot: WIDE, scene: null,
        area: { x: 0.5, y: (floor * 0.53) / height, w: 0.94, h: (floor * 0.86) / height },
      },
    ];
  };

  let open = 0;
  const turnTo = (index: number) => {
    if (index === open) return;
    open = index;
    leaves.forEach((leaf, i) => {
      leaf.classList.toggle('is-open', i === open);
      leaf.classList.toggle('is-turned', i < open);
    });
    const name = (i: number) => leaves[i].dataset.tagName!;
    number.textContent = `Page ${open + 1} of ${leaves.length}`;
    back.hidden = open === 0;
    if (open) { back.hash = steps[open - 1].id; back.ariaLabel = `Back: ${name(open - 1)}`; }
    const last = open === leaves.length - 1;
    next.hash = last ? 'school' : steps[open + 1].id;
    next.firstElementChild!.textContent = `Next: ${last ? 'School' : name(open + 1)}`;
  };

  /** Which two stops the scroll position is between, and how far along. */
  const place = () => {
    const y = window.scrollY;
    let i = 0;
    while (i < stops.length - 2 && y > stops[i + 1].at) i += 1;
    const a = stops[i], b = stops[i + 1];
    return { i, a, b, t: glide((y - a.at) / Math.max(1, b.at - a.at)) };
  };
  const update = () => {
    const { i, a, b, t } = place();
    const scene = t > 0.5 ? b.scene : a.scene;
    journey.dataset.at = scene ?? 'surface';
    journey.classList.toggle('is-ending', i === stops.length - 2 && t > 0.5);
    // The book leaves the screen open at the page it was on.
    if (scene) turnTo(steps.findIndex((s) => s.id === scene));
  };
  const remeasure = () => { measure(); update(); };
  remeasure();
  new ResizeObserver(remeasure).observe(document.body);
  void document.fonts.ready.then(remeasure);
  window.addEventListener('scroll', update, { passive: true });

  const visit = (slug: string) => {
    const stop = stops.find((s) => s.scene === slug);
    if (stop) window.scrollTo({ top: stop.at, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  // Turning by hand: a sideways swipe on the book, or the arrow keys.
  let from: { x: number; y: number } | null = null;
  book.addEventListener('pointerdown', (e) => { from = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null; });
  book.addEventListener('pointercancel', () => { from = null; });
  book.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) next.click();
    else if (open) back.click();
  });
  document.addEventListener('keydown', (e) => {
    if (journey.dataset.at === 'surface' || journey.classList.contains('is-walking') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowRight') next.click();
    if (e.key === 'ArrowLeft' && open) back.click();
  });

  const rig = (): Rig => {
    const { i, a, b, t } = place();
    // Beside the opening words a full turn would swing Bifrost over them; at the end there are none.
    const ending = i === stops.length - 2 && t > 0.5;
    const free = ending || (!SIDE_BY_SIDE.matches && i === 0 && t < 0.5);
    const spin: Rig['spin'] = free ? [-Infinity, Infinity] : a.scene || t > 0.5 ? [-0.5, 0.5] : [-1.2, 0.95];
    return {
      scene: t > 0.5 ? b.scene : a.scene,
      finale: ending,
      bookEnds,
      spin,
      shot: {
        target: a.shot.target.map((v, k) => mix(v, b.shot.target[k], t)) as Shot['target'],
        yaw: mix(a.shot.yaw, b.shot.yaw, t), pitch: mix(a.shot.pitch, b.shot.pitch, t),
        size: [mix(a.shot.size[0], b.shot.size[0], t), mix(a.shot.size[1], b.shot.size[1], t)],
      },
      area: { x: mix(a.area.x, b.area.x, t), y: mix(a.area.y, b.area.y, t), w: mix(a.area.w, b.area.w, t), h: mix(a.area.h, b.area.h, t) },
    };
  };
  return { rig, visit };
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
  const { createWorld } = await import('./world/world');
  const world: World | null = await createWorld({
    canvas,
    tags,
    labels: Array.from(journey.querySelectorAll<HTMLElement>('.sign')),
    caption: $('.caption'),
    tally: $('.tally'),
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
}

setupGreeting();
const tour = createTour($<HTMLCanvasElement>('.stage__world'));
void loadAtlas().then((atlas) => {
  document.querySelectorAll<HTMLCanvasElement>('.band').forEach((band) => createBand(band, atlas));
  return setupIsland(tour);
}).catch((error) => console.warn('The island could not start; the page works without it.', error));
