// How large the book is drawn: whole pixels wherever that comes close to filling the room there is.
// It runs before anything shows, so the page never moves. One pixel of the book is var(--u).
(() => {
  const root = document.documentElement;
  function fit() {
    const w = innerWidth, h = innerHeight, d = devicePixelRatio;
    const side = w >= 900 && w >= h;
    const size = side ? Math.min(5, (h - 53) / 196, w * .442 / 146)
                      : Math.min(3.5, h * .59 / 196, w * .9 / 146);
    const whole = Math.floor(size * d) / d;
    const u = whole >= size * .91 ? whole : size;
    // Keep the original type size and the island-facing edge when a
    // whole device pixel makes the book a little narrower.
    const nominal = Math.floor(size) >= size * .91 ? Math.floor(size) : size;
    const set = (name, value) => root.style.setProperty(name, value + 'px');
    set('--u', u);
    set('--b', u / 2);
    set('--reading', Math.max(nominal,u));
    set('--left', Math.round((side ? w * .064 + 146 * (nominal - u) : (w - 146 * u) / 2) * d) / d);
    set('--top', Math.round(((h - 197 * u) * (side ? .5 : 1) - (side ? 0 : 20)) * d) / d);
    root.classList.toggle('side', side);
    root.classList.toggle('soft', u !== whole);
    root.classList.toggle('compact-book', u < nominal);
  }
  fit();
  addEventListener('resize', fit);
})();
