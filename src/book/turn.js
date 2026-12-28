// How a page of the book turns: a soft sheet, a little different every time. It is cut into strips, each hinged to the last,
// so it bends as it lifts, passes over the cords and goes round behind the cover. All its movement is worked out when it starts.

export function turnPages() {
  const book = document.querySelector('.book');
  if (!book || !book.animate) return;
  const journey = book.closest('.journey');
  const leaves = [...book.querySelectorAll('.book__leaves > .leaf')];
  const index = () => leaves.findIndex(leaf => leaf.dataset.scene === journey.dataset.at);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const turns = book.querySelector('.turns');
  const number = turns.querySelector('.turns__number');
  const root = document.documentElement;
  const blank = new Image();
  blank.src = root.classList.contains('soft') ? '/book/reverse6.png' : '/book/reverse.png';
  const W = 129, H = 165, N = 16, samples = 48;
  const rad = Math.PI/180;
  const clamp = v => Math.min(1, Math.max(0,v));
  function smooth(a,b,t) {
    const f = clamp((t-a)/(b-a));
    return f*f*(3-2*f);
  }
  function div(name,...kids) {
    const el = document.createElement('div');
    el.className = name;
    el.append(...kids);
    return el;
  }

  function imprint(page,includeArrows=true) {
    const copy = turns.cloneNode(true);
    copy.className = 'imprint';
    copy.ariaHidden = 'true';
    copy.inert = true;
    copy.querySelector('.turns__page').removeAttribute('aria-live');
    const text = copy.querySelector('.turns__number');
    text.className = '';
    text.textContent = (page+1)+' of '+leaves.length;
    // The lower page uses the real arrows so they remain clickable.
    if (!includeArrows) {
      copy.replaceChildren(copy.querySelector('.turns__page'));
      return copy;
    }
    if (!page) copy.querySelector('.turn--back').remove();
    for (const arrow of copy.querySelectorAll('.turn')) {
      const original = turns.querySelector('.'+arrow.classList[1]);
      arrow.replaceChildren();
      arrow.removeAttribute('href');
      arrow.classList.toggle('is-lit',original.matches(':hover,:focus-visible'));
    }
    return copy;
  }

  // Rotate about each crease in the preceding panel's local coordinates.
  // All axes pass through the same point outside the page, so the two
  // sides of every cut coincide for their full length without stretching.
  function fold(r, u, v, angle) {
    const c = Math.cos(angle), s = Math.sin(angle), k = 1-c;
    for (let i=0; i<9; i+=3) {
      const x=r[i], y=r[i+1], z=r[i+2], dot=(u*x+v*y)*k;
      r[i]   = x*c + u*dot - v*z*s;
      r[i+1] = y*c + v*dot + u*z*s;
      r[i+2] = z*c + (v*x-u*y)*s;
    }
  }

  // Interpolate the tangent angles with matching speeds at the joins.
  // The harmonic mean keeps the path monotone even on a very short fall.
  function path(times,angles) {
    const last=times.length-1;
    const slope=times.slice(1).map((t,i)=>(angles[i+1]-angles[i])/(t-times[i]));
    const speed=times.map((_,i)=>{
      if (!i || i===last) return 0;
      const a=slope[i-1], b=slope[i];
      return a*b>0 ? 2*a*b/(a+b) : 0;
    });
    return t=>{
      let i=0;
      while (i<last-1 && t>times[i+1]) i++;
      const dt=times[i+1]-times[i], f=(t-times[i])/dt;
      return angles[i]+(angles[i+1]-angles[i])*f*f*(3-2*f)
        + dt*f*(1-f)*((1-f)*speed[i]-f*speed[i+1]);
    };
  }

  function lift(page, direction, preview=false) {
    const random = (a,b) => a+(b-a)*(preview ? .5 : Math.random());
    const pace = random(0,1);
    const sign = random(0,1)<.5 ? 1 : -1;
    const distance = random(185,345);
    const depth = random(0,1);
    const centre = random(.53,.64);
    const elevation = random(.055,.105);
    const swing = random(0,1);
    const flutter = Math.max(0,random(-3,2));
    const drift = random(0,1);
    const flat = random(0,1)<1/3;
    const duration = preview ? 1500 : Math.round((flat ? 710 : 795) + pace*(flat ? 95 : 150));
    const liftTime = random(.155,.225);
    const pivot = .63, hang = .75, release = .86;
    const turnTime = random(.58,.835);
    const landing = random(.17,.57);
    const pass = random(.38,.445);
    const times = [0,liftTime,pass,pivot,hang,release,1];
    const tipLeads = random(0,1)<.5;
    const lag = flat ? 4+9*swing : 9+16*swing;
    // The root and tip follow separate arcs. Which reaches the back first
    // determines which corner hangs in the air as the other tucks away.
    const rootAngle = path(times,[0,flat?7:1,flat?43:20,90,
      flat?184:117+62*drift,tipLeads ? 265-lag : 265,270]);
    const tipAngle = path(times,[0,80+24*depth,flat?113+15*depth:146+18*depth,
      flat?133+21*depth:170+40*swing,flat?194:208+31*swing,tipLeads ? 265 : 265-lag,270]);
    const unit = parseFloat(root.style.getPropertyValue('--u'));
    const headroom = parseFloat(root.style.getPropertyValue('--top'))/unit;
    const eye = 1300, pole = sign>0 ? 7-distance : 172+distance;
    const correction = 10*Math.max(0,(sign>0 ? 14 : 23)-headroom);
    const camera = 89.5 + elevation*eye - correction - pole;
    const spread = 1+H/distance;
    // Creases run all the way out to the nearer corner. The farther
    // corner belongs to an earlier panel, so the free edge can curve.
    const step = W/N;
    const strips = Array.from({length:N},(_,i)=>{
      const x = i*step, length = Math.hypot(x,distance);
      return { x, u:-sign*x/length, v:-distance/length, turn:[], light:[], edge:1, seen:1 };
    });
    const cast=[], floorTrack=[], edgeLight=[], travel=[];
    const projection = 'px,'+camera*unit+'px) perspective('+eye*unit+'px) translateY('+
      -camera*unit+'px) matrix3d(';
    for (let n=0; n<=samples; n++) {
      const t = n/samples;
      // A wave of curvature travels from the lifted corner to the binding.
      // The hinge catches up and then carries the loose end round the back.
      const base = rootAngle(t);
      const fall = smooth(pivot,hang,t);
      const bend = centre+.14*(1-smooth(0,pass,t))-.19*smooth(pass,pivot,t);
      const flick = flutter*smooth(release,release+.04,t)*(1-smooth(release+.04,1,t));
      const curl = tipAngle(t)-base+(tipLeads ? -flick : flick);
      const slide = -3.6*smooth(pivot-.105,pivot+.015,t)-4.4*smooth(pivot,hang+.075*drift,t);
      floorTrack.push('translateX('+slide*unit+'px)');
      edgeLight.push(smooth(0,.07,t)*(1-smooth(release,1,t)));
      const r = [1,0,0,0,1,0,0,0,1];
      let prev=0, nearReach=0, farReach=0, height=0, reachX=0;
      for (const [i,p] of strips.entries()) {
        const f = (i+.5)/N;
        const belly = smooth(bend-.42,bend+.42,f);
        const profile = belly+(smooth(.025+.13*drift,.36+.53*drift,f)-belly)*fall;
        const angle = rad*(base+curl*profile);
        fold(r,p.u,p.v,angle-prev);
        prev=angle;
        p.turn.push('translate('+slide*unit+projection+
          [r[0],r[3],r[6],0,r[1],r[4],r[7],0,r[2],r[5],r[8],0,0,0,0,1].map(v=>Math.round(v*1e7)/1e7).join(',')+')');
        const seen = r[8]+r[5]*camera/eye;
        if (seen<=0 && p.seen>0 && p.edge===1) p.edge = (n-1+p.seen/(p.seen-seen))/samples;
        p.seen = seen;
        p.light.push(.35*(1-Math.min(1,Math.abs(seen)))**1.2 + .16*smooth(pivot,release,t));
        // Project both ends of every crease along the light direction.
        // The outermost point casting the shadow moves in from the tip.
        const near = p.x+step, far = Math.min(W,near*spread);
        const z0=r[6]*near+r[7]*sign*distance;
        const z1=r[6]*far+r[7]*sign*(distance+H);
        nearReach=Math.max(nearReach,r[0]*near+r[1]*sign*distance+.30*z0);
        if (p.x*spread<W)
          farReach=Math.max(farReach,r[0]*far+r[1]*sign*(distance+H)+.30*z1);
        height=Math.max(height,z0,p.x*spread<W ? z1 : 0);
        if (near*spread>=W) {
          const mid = 1+H/(2*distance);
          const project = y => eye*(r[0]*W+r[1]*y)/(eye-r[6]*W-r[7]*y);
          if (i===N-1) reachX+=.25*project(sign*distance);
          if (p.x*spread<W) reachX+=.25*project(sign*(distance+H));
          if (p.x*mid<W && near*mid>=W) reachX+=.5*project(sign*(distance+H/2));
        }
      }
      travel.push(reachX+slide);
      const width=8+.64*height, reach=(nearReach+farReach)/2;
      cast.push({ transform:'translateX('+(reach-.57*width)*unit+'px) skewX('+
        Math.atan(sign*(farReach-nearReach)/H)+'rad) scale('+width/40+',4.1)',
        opacity:.41*smooth(0,13,height)*(1-smooth(pivot-.08,pivot+.10,t)) });
    }

    // Space the samples by projected travel. Once the tip clears the
    // spine the angular motion matters more than its horizontal speed.
    const offsets = [0];
    const peak = travel.indexOf(Math.min(...travel));
    function paceArc(from,to,start,finish,weight) {
      const length = [0];
      for (let n=from+1;n<=to;n++) {
        const x = (travel[n]+travel[n-1])/2;
        const visible = 1-smooth(26,73,-x);
        length.push(length.at(-1)+Math.abs(travel[n]-travel[n-1])*visible);
      }
      for (let n=from+1;n<=to;n++) {
        const part = (1-weight)*(n-from)/(to-from) + weight*length[n-from]/length.at(-1);
        offsets[n]=start+(finish-start)*part;
      }
      offsets[to]=finish;
    }
    paceArc(0,peak,0,turnTime,.56);
    paceArc(peak,samples,turnTime,1,landing);

    const face = div('full',div('stock'));
    face.append(leaves[page].cloneNode(true),imprint(page));
    const shadow = div('cast');
    const floor = div('floor',shadow);
    // The loop pixels occupy [0,9), behind this sheet. The hinge starts
    // at 9, then follows the loop towards 1. Only the interval from the
    // hinge to 9 remains visible through the sweep of the underside.
    const sheet = div('sheet',floor);
    sheet.inert = true;
    sheet.ariaHidden = 'true';
    sheet.style.setProperty('--pole',pole);
    const moves = [];
    const timing = {duration,fill:'both',direction:direction>0 ? 'normal' : 'reverse'};
    function play(el,frames) {
      if (Array.isArray(frames)) frames.forEach((frame,n)=>frame.offset=offsets[n]);
      else frames.offset=offsets;
      moves.push(el.animate(frames,timing));
    }
    play(shadow,cast);
    play(floor,{transform:floorTrack});
    const hinges = [strips[0].light];
    for (let i=1;i<N;i++) hinges.push(strips[i].light.map((v,n)=>(v+strips[i-1].light[n])*.5));
    hinges.push(strips[N-1].light);
    for (const [i,p] of strips.entries()) {
      // Cut once around all the layers. The opaque overlap then blends
      // identical colours at the seam, including the ink and the light.
      const last=i===N-1, left=Math.max(0,p.x-.5), right=last ? W : p.x+step;
      const wide=Math.min(W,right*spread)-left;
      const pct = x => (x-left)/wide*100+'%';
      const top = sign>0 ? 1 : spread, bottom = sign>0 ? spread : 1;
      const cut='polygon('+pct(left*top)+' 0,'+pct(right*top)+' 0,'+
        pct(right*bottom)+' 100%,'+pct(left*bottom)+' 100%)';
      const back=div('window',div('full',div('stock blank')));
      const a=div('ramp'), b=div('ramp');
      const front=div('window',last ? face : face.cloneNode(true));
      const sides=div('sides',back,front);
      const panel=div('panel',div('cut',sides,a,b));
      const angle = x => Math.atan(x/distance);
      const start=sign>0 ? Math.PI-angle(right) : angle(p.x);
      const stop=sign>0 ? Math.PI-angle(p.x) : angle(right);
      panel.style.cssText='--x:'+(9+left)+';--w:'+wide+';--cut:'+cut+
        ';--a:'+start+'rad;--mid:'+(start+stop)/2+'rad;--b:'+stop+'rad';
      play(panel,{transform:p.turn});
      // Both faces are in place from the start, so nothing has to be drawn
      // half way. The printed one goes at zero projected width.
      const at=p.edge*samples, n=Math.min(samples-1,Math.floor(at));
      const offset=offsets[n]+(at-n)*(offsets[n+1]-offsets[n]);
      moves.push(front.animate([{opacity:1,offset:0},{opacity:1,offset},
                                {opacity:0,offset},{opacity:0,offset:1}],timing));
      play(a,{opacity:hinges[sign>0?i+1:i]});
      play(b,{opacity:hinges[sign>0?i:i+1]});
      // Intersect this panel with x=W. Only the pieces cut by the free
      // edge need a side face, perpendicular to their own paper surface.
      if (right*spread>W) {
        const edge = div('paper-edge');
        const lo = Math.max(0,distance*(W/right-1)-.22);
        const hi = Math.min(H,distance*(W/p.x-1)+.22);
        edge.style.cssText='top:'+((7+(sign>0?lo:H-hi))*unit)+'px;height:'+((hi-lo)*unit)+'px';
        panel.classList.add('has-edge');
        panel.append(edge);
        play(edge,{opacity:edgeLight});
      }
      sheet.append(panel);
    }
    if (preview) {
      const stage = div('book rehearsal',sheet);
      stage.inert = true;
      stage.ariaHidden = 'true';
      document.body.append(stage);
      return {moves,sheet:stage};
    }
    const under=leaves[page+1], footer=imprint(page+1,false);
    book.append(footer);
    under.classList.add('under');
    book.classList.add('is-turning');
    book.append(sheet);
    return {sheet,moves,under,footer,page,direction,initial:direction,duration};
  }

  let current=index(), goal=current, active, preview;
  // The first turn makes the graphics chip prepare for this kind of drawing,
  // which takes a fifth of a second. Do it once, unseen, while the page loads.
  function endPreview() {
    if (!preview) return;
    preview.moves[0].onfinish=null;
    for (const move of preview.moves) move.cancel();
    preview.sheet.remove();
    preview=null;
  }
  document.fonts.ready.then(()=>{
    if (motion.matches || active || !book.isConnected) return;
    preview=lift(0,1,true);
    preview.moves[0].onfinish=endPreview;
  });
  function clear() {
    if (!active) return;
    active.moves[0].onfinish=null;
    for (const move of active.moves) move.cancel();
    active.sheet.remove();
    active.footer.remove();
    active.under.classList.remove('under');
    book.classList.remove('is-turning');
    active=null;
  }
  function follow() {
    if (goal<0 || current<0 || motion.matches) {
      clear();
      current=goal;
      return;
    }
    if (active) {
      const direction = goal>active.page ? 1 : -1;
      if (active.direction!==direction) {
        active.direction=direction;
        // reverse() rewinds to the far end when called at time zero.
        // A second press in the very same frame should just undo the first.
        const time=active.moves[0].currentTime;
        if (direction===active.initial ? time>=active.duration : time<=0) {
          land();
        } else {
          for (const move of active.moves) move.reverse();
        }
      }
      return;
    }
    if (goal===current) return;
    const direction=Math.sign(goal-current);
    const page=Math.min(current,current+direction);
    endPreview();
    active=lift(page,direction);
    const clock=active.moves[0];
    clock.onfinish=()=>{
      if (active?.moves[0]!==clock || clock.playState!=='finished') return;
      land();
    };
  }
  function land() {
    current=active.page+(active.direction>0?1:0);
    clear();
    follow();
  }
  motion.addEventListener('change',follow);
  new MutationObserver(()=>{
    goal=index();
    if (goal>=0) number.textContent=(goal+1)+' of '+leaves.length;
    follow();
  }).observe(journey,{attributeFilter:['data-at']});
}
