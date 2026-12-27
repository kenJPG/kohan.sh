import { FRAMES, LENS, SCENERY, SCENES, SET, scenery } from '../island';
import type { Vec3 } from '../mat4';
import { clamp, ease, jitter, mix, passes, type Act } from '../stage';

// Synthetic data, made in the open: the set turns into another place, the same
// iron golem walks on, and the picture taken of it arrives already labelled.
// The pictures are real ones, shot from the observer and hung on the wall.

const EVERY = 4.4;
/** The change sweeps from the back left corner to the front right. */
const SWEEP = 0.085;
const WALK = 1.35, BOX = 1.45, SNAP = 2.05, HUNG = 3.05;
const YELLOW: [number, number, number] = [1, 0.89, 0.2];
/** Where the golem stops for each picture, and which way it faces. */
const MARKS: [x: number, z: number, yaw: number][] = [[-19.2, -21.4, -0.15], [-20.1, -20.9, 0.5], [-18.8, -21.9, -0.75], [-19.6, -20.8, 0.15], [-20.2, -21, -0.45], [-18.9, -21.2, 0.35], [-19, -22, -1]];
const REACH = 0.9, HEIGHT = 2.72;
const EYE: Vec3 = [LENS[0] + 0.6, LENS[1] + 0.45, LENS[2] - 0.2];
const COUNT = SCENES.length;
const mark = (n: number) => MARKS[((n % MARKS.length) + MARKS.length) % MARKS.length];

export const filmset: Act = {
  slug: 'bifrost', start: EVERY * 5, restarts: true,
  // It goes on in the background, so an arriving visitor joins at the start of whichever place is due next.
  again: (t) => Math.ceil((t - SNAP) / EVERY) * EVERY,
  still: EVERY * 4 + HUNG + 0.2, rehearse: [1, 2, 3, 4].map((n) => EVERY * n + SNAP),
  play(stage, t, dt) {
    const n = Math.floor(t / EVERY), s = t - n * EVERY;
    const here = n % COUNT, { name, sky } = SCENES[here];

    // ── The set ──
    for (let i = 0; i < SET.wide; i++) for (let k = 0; k < SET.wide; k++) {
      const due = (i + k) * SWEEP;
      if (dt ? !passes(s, dt, due + 0.001) : false) continue;
      for (let j = 0; j < SET.tall; j++) stage.swap([SET.x + i, SET.y + j, SET.z + k], SCENERY, scenery(here, i, j, k));
      if (dt) stage.crumbs([SET.x + i, SET.y + 1, SET.z + k], scenery(here, i, 0, k), 2);
    }

    // ── The golem ──
    const [ax, az] = mark(n - 1), [bx, bz, facing] = mark(n);
    const f = ease(s / WALK), walking = s < WALK && n > 0;
    const heading = Math.atan2(bx - ax, bz - az);
    const turn = ease((s - WALK + 0.35) / 0.5);
    const x = n ? mix(ax, bx, f) : bx, z = n ? mix(az, bz, f) : bz;
    const y = SET.y + 1;
    const wave = s > SNAP + 0.2 ? Math.sin(clamp((s - SNAP - 0.2) / 1) * Math.PI) * 1.9 : 0;
    stage.mob('iron_golem', { x, y, z, yaw: n ? mix(heading > 1.6 ? heading - 6.283 : heading, facing, turn) : facing, stride: walking ? s * 9 : 0, arm: wave });
    if (s > BOX) {
      const loose = 1 + (1 - ease((s - BOX) / 0.35)) * 0.7;
      stage.box([x - REACH * loose, y + 0.03, z - REACH * loose], [x + REACH * loose, y + HEIGHT * loose, z + REACH * loose], YELLOW);
    }

    // ── The picture ──
    if (passes(t, dt, n * EVERY + SNAP) || (!dt && Math.abs(s - SNAP) < 0.01)) {
      stage.snap(n % FRAMES.length, EYE, [x, y + 1.35, z], sky);
      if (dt) for (let i = 0; i < 14; i++) stage.emit(['spark_7', 'spark_5', 'spark_1'], [EYE[0], EYE[1] + 0.2, EYE[2] - 0.4], [jitter(2.2), jitter(2.2), -1 - Math.random() * 2], 0.4, 0.16, 0);
    }
    const flash = s > SNAP - 0.12 && s < SNAP + 0.16;
    stage.swap(LENS, ['camera', 'camera_on'], flash ? 'camera_on' : 'camera');
    if (flash) stage.block('redstone_lamp_on', LENS[0] + 0.5, LENS[1] + 1.5, LENS[2] + 0.5, 1.02, 0, true);
    for (let back = 0; back < FRAMES.length; back++) {
      const shot = s >= SNAP ? n - back : n - 1 - back;
      if (shot < 0) break;
      const slot = shot % FRAMES.length, [px, py, pz] = FRAMES[slot];
      const age = t - (shot * EVERY + SNAP);
      // Out of the observer, a moment to look at it, then up on the wall.
      const out = ease(age / 0.35), fly = ease((age - 0.4) / (HUNG - SNAP - 0.4));
      const hold: Vec3 = [LENS[0] + 1.4, LENS[1] + 2.4, LENS[2] + 0.8];
      const from: Vec3 = [mix(LENS[0] + 0.5, hold[0], out), mix(LENS[1] + 0.5, hold[1], out), mix(LENS[2] + 1.1, hold[2], out)];
      const settle = fly >= 1 ? 1 + Math.sin(clamp((age - HUNG + SNAP) / 0.25) * Math.PI) * 0.06 : 1;
      stage.picture(slot, [mix(from[0], px, fly), mix(from[1], py, fly) + Math.sin(fly * Math.PI) * 0.8, mix(from[2], pz, fly)], mix(0.3 + out * 2.3, 2.15, fly) * settle);
    }
    // The cartographer looks after the wall.
    const pleased = clamp((s - HUNG) / 0.8);
    stage.mob('villager_cartographer', { x: -7.6, y: y + Math.abs(Math.sin(pleased * Math.PI * 2)) * 0.3, z: -21.4, yaw: -1.9 + Math.sin(t * 0.7) * 0.25 });

    // ── Writing ──
    const above: Vec3 = [-19, 12.6, -22];
    if (s < SNAP) stage.caption([{ text: 'Missing from the data', tone: 'grey' }, { text: name }], above);
    else stage.caption([{ text: 'Added to the data', tone: 'grey' }, { text: name, tone: 'yellow' }], above);
    stage.note(s < SNAP ? { text: name } : { text: name, tone: 'yellow' }, above);
    const taken = n + (s >= SNAP ? 1 : 0);
    stage.tally('Training data', [{ name: 'pictures', count: String(taken) }, { name: 'labelled', count: String(taken), done: taken > 0 }]);
  },
};
