// Carries the page over the last bit of the ending, so nobody has to land on it exactly. Everywhere else the page scrolls freely.
// Only on the way down, and only once the finger is off and the page has all but stopped.
const NEAR = .25; // how far down the window the ending may still be, as a share of its height

export function arrive() {
  const ending = document.querySelector('.hello'), page = document.documentElement;
  let last = scrollY, down = false, fingers = 0, quiet = 0;
  const settle = () => {
    const left = page.scrollHeight - innerHeight - scrollY;
    if (fingers || !down || left < 2 || ending.getBoundingClientRect().top > innerHeight * NEAR) return;
    scrollTo({ top: page.scrollHeight, behavior: 'smooth' });
  };
  const soon = () => { clearTimeout(quiet); quiet = setTimeout(settle, 90); };
  addEventListener('scroll', () => { if (Math.abs(scrollY - last) > 1) down = scrollY > last; last = scrollY; soon(); }, { passive: true });
  for (const type of ['touchstart', 'touchend', 'touchcancel']) addEventListener(type, (e) => { fingers = e.touches.length; soon(); }, { passive: true });
}
