// How a page of the book turns: one stiff sheet swings over the stitches in nine held drawings, as in pixel art.
// The sheet is a sprite (public/book/turn.png). The words are leaned over with it, pose by pose.

// How far the sheet's free edge reaches from the stitches and how high it rises, in book pixels. The sprite uses the same numbers.
const poses = [[127, 3], [117, 6], [97, 9], [67, 11], [33, 12], [2, 12], [-16, 10], [-24, 4], [-13, -3]];
// How long each pose is held, in milliseconds.
const holds = [105, 90, 80, 70, 60, 60, 70, 85, 105];

export function turnPages() {
  const duration = holds.reduce((sum,ms) => sum+ms,0);
  const book = document.querySelector('.book');
  if (!book || !book.animate) return;
  const journey = book.closest('.journey');
  const leaves = [...book.querySelectorAll('.book__leaves > .leaf')];
  const index = () => leaves.findIndex(leaf => leaf.dataset.scene === journey.dataset.at);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const number = book.querySelector('.turns__number');

  // Only the original navigation remains interactive. The upper sheet has
  // its arrows painted into the sprite. The lower sheet shows both arrows.
  function imprint(leaf, page) {
    const footer = document.createElement('div');
    footer.className = 'turn-imprint';
    footer.ariaHidden = 'true';
    const label = number.parentElement.cloneNode(true);
    label.removeAttribute('aria-live');
    label.lastElementChild.className = '';
    label.lastElementChild.textContent = (page + 1) + ' of ' + leaves.length;
    footer.append(label);
    leaf.append(footer);
  }

  let current = index(), goal = current, active;
  function clear() {
    if (!active) return;
    const { animation, page } = active;
    animation.onfinish = null;
    animation.cancel();
    for (const leaf of [leaves[page], leaves[page+1]]) {
      leaf.classList.remove('print','under');
      leaf.querySelector('.turn-imprint').remove();
    }
    book.classList.remove('is-turning');
    active = null;
  }

  // One sheet at a time. Extra clicks change the destination. Crossing
  // the current hinge reverses the running animation at its current time.
  function follow() {
    if (goal < 0 || current < 0 || motion.matches) {
      clear();
      current = goal;
      return;
    }
    if (active) {
      const direction = goal > active.page ? 1 : -1;
      if (active.direction !== direction) {
        active.direction = direction;
        active.animation.reverse();
      }
      return;
    }
    if (goal === current) return;
    const direction = Math.sign(goal-current);
    const page = Math.min(current, current+direction);
    const front = leaves[page], under = leaves[page+1];
    front.classList.add('print');
    under.classList.add('under');
    imprint(front, page);
    imprint(under, page+1);
    book.classList.add('is-turning');

    // One stepped clock keeps the ink and the sprite in the same paint,
    // even if the compositor gets ahead of the main thread.
    const frames = poses.map(([width,rise],i) => ({
      '--sheet-position':(page ? 100 : 0) + '% ' + 100*i/(poses.length-1) + '%',
      // Reveal each whole control when the page clears its left edge.
      '--show-next':9+width <= 101 ? '1' : '0',
      '--show-label':9+width <= 55 ? '1' : '0',
      '--show-back':9+width <= 25 ? '1' : '0',
      '--print-plane':'matrix(' + width/129 + ',' + -rise/129 + ',0,1,0,0)',
      '--print-visible':width > 2 ? '1' : '0',
      offset:holds.slice(0,i).reduce((sum,ms) => sum+ms,0)/duration,
      easing:'steps(1, end)'
    }));
    frames.push({...frames.at(-1),offset:1});
    const animation = book.animate(frames, {duration, fill:'both'});
    animation.playbackRate = direction;
    animation.currentTime = direction > 0 ? 0 : duration;
    active = {animation, page, direction};
    animation.onfinish = () => {
      if (active?.animation !== animation || animation.playState !== 'finished') return;
      current = page + (active.direction > 0 ? 1 : 0);
      clear();
      follow();
    };
  }
  motion.addEventListener('change', follow);
  new MutationObserver(() => {
    goal = index();
    // The site's own label update is delayed. Short reversals and reduced
    // motion can expose the real footer before that timer fires.
    if (goal >= 0) number.textContent = (goal + 1) + ' of ' + leaves.length;
    follow();
  }).observe(journey, {attributeFilter:['data-at']});
}
