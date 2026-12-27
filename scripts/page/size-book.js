// How large the book is drawn: whole pixels wherever that comes close to filling the room there is.
// It runs before anything shows, so the page never moves. One pixel of the book is var(--u).
(() => {
  const root = document.documentElement;
  function fit() {
    const w = innerWidth, h = innerHeight, d = devicePixelRatio;
    const side = w >= 900 && w >= h;
    const size = side ? Math.min(5, (h - 56) / 196, w * .44 / 146)
                      : Math.min(3.5, h * .59 / 196, w * .9 / 146);
    const whole = Math.floor(size * d) / d;
    const u = whole >= size * .91 ? whole : size;
    const set = (name, value) => root.style.setProperty(name, value + 'px');
    set('--u', u);
    set('--b', u / 2);
    set('--left', Math.round((side ? w * .064 : (w - 146 * u) / 2) * d) / d);
    set('--top', Math.round(((h - 196 * u) * (side ? .5 : 1) - (side ? 0 : 20)) * d) / d);
    root.classList.toggle('soft', u !== whole);
    root.classList.toggle('side', side);
  }
  fit();
  addEventListener('resize', fit);
})();
