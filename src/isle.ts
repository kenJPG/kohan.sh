import { WIDE } from './world/island';

/** Brings the island in the opening of the phone page to life. Until then, and wherever it cannot run, a picture of it stands there. */
export async function wakeIsland(): Promise<void> {
  const journey = document.querySelector<HTMLElement>('.journey')!;
  const canvas = journey.querySelector<HTMLCanvasElement>('.stage__world')!;
  const slot = journey.querySelector<HTMLElement>('.hero__isle')!;
  const { createWorld } = await import('./world/world');
  const nowhere = () => document.createElement('p');

  // The canvas fills the whole opening, so nothing that flies past the slot is cut off at its edge.
  let area = { x: 0.5, y: 0.5, w: 1, h: 1 };
  const measure = () => {
    const all = canvas.getBoundingClientRect(), own = slot.getBoundingClientRect();
    area = { x: (own.left + own.width / 2 - all.left) / all.width, y: (own.top + own.height / 2 - all.top) / all.height, w: own.width / all.width, h: own.height / all.height };
    canvas.style.setProperty('--isle-top', `${Math.round(own.top - all.top)}px`);
  };

  const world = await createWorld({
    canvas, tags: new Map(), labels: [], caption: nowhere(), tally: nowhere(),
    roomy: () => false, reducedMotion: false, takesOver: true,
    rig: () => ({ shot: WIDE, area, bookEnds: 0, spin: [-0.8, 0.8], scene: null, finale: false }),
    onWalkChange() {}, onNear() {}, onVisit() {},
    onLost: () => journey.classList.replace('has-world', 'no-world'),
  });
  if (!world) return;

  journey.classList.replace('no-world', 'has-world');
  measure();
  new ResizeObserver(measure).observe(slot);
  let visible = true;
  const sync = () => (visible && !document.hidden ? world.start() : world.stop());
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}
