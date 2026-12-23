// Fills the bar as each piece arrives. Runs before anything else has loaded, so it is plain
// script in the page. The numbers are roughly how many kilobytes each piece weighs.
(function () {
  var root = document.documentElement, screen = document.querySelector('.loading');
  var level = screen.querySelector('.loading__level'), fill = screen.querySelector('i');
  var weights = { page: 12, title: 17, text: 47, script: 12, textures: 31, code: 25, world: 36 };
  var total = 180, have = 0, shown = 0, over = false;
  root.classList.add('is-loading');

  function finish() {
    if (over) return;
    over = true;
    draw(100);
    screen.classList.add('is-done');
    setTimeout(function () { root.classList.remove('is-loading'); screen.remove(); }, 400);
  }
  function draw(to) {
    shown = to;
    level.textContent = Math.floor(to) + '%';
    fill.style.width = to + '%';
    screen.setAttribute('aria-valuenow', Math.floor(to));
  }
  function tick() {
    if (over) return;
    // Catches up with what has arrived, then inches on, so it never looks stuck.
    var real = (have / total) * 100, soon = Math.min(98, real + 14);
    draw(shown + Math.max((real - shown) * 0.16, (soon - shown) * 0.006));
    requestAnimationFrame(tick);
  }
  /** Call with the name of a piece as it arrives. */
  window.arrived = function (piece) {
    have += weights[piece] || 0;
    weights[piece] = 0;
    // The island and both typefaces: nothing will jump about after this.
    if (!weights.world && !weights.title && !weights.text) finish();
  };
  window.arrived('page');
  tick();

  function font(name, piece) {
    var got = function () { window.arrived(piece); };
    document.fonts.load('1em "' + name + '"').then(got, got);
  }
  font('Jersey 15', 'title');
  font('Schibsted Grotesk', 'text');
  // Never keep anyone waiting for the scenery: the words are ready long before it.
  setTimeout(finish, 6000);
  addEventListener('error', function (e) { if (e.target && e.target.tagName === 'SCRIPT') finish(); }, true);
})();
