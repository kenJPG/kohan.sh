import { GATE_Z, PENS, SLIME } from '../island';
import type { Vec3 } from '../mat4';
import { along, drizzle, ease, jitter, lengthOf, passes, type Act, type Tally } from '../stage';

// Whatever steps out of the portal gets a box, a name and a pen. Not everything
// that steps out is livestock.

type Kind = 'cow' | 'pig' | 'sheep' | 'creeper';
const ORDER: Kind[] = ['cow', 'creeper', 'pig', 'sheep', 'cow', 'creeper', 'sheep', 'pig'];
const EVERY = 2.8;
const SPEED = 2.1;
/** Animals leave as they came, by portal, once two rounds have passed. */
const STAY = ORDER.length * 2;
const SIZE: Record<Kind, { r: number; h: number }> = { cow: { r: 0.8, h: 1.62 }, pig: { r: 0.72, h: 1.12 }, sheep: { r: 0.76, h: 1.5 }, creeper: { r: 0.45, h: 1.74 } };
const YELLOW: [number, number, number] = [1, 0.89, 0.2], RED: [number, number, number] = [1, 0.22, 0.16];

const LANE = 5, DOOR = 12.6, ARCH = 15.5, PAD = 28.6;
const SEEN = (ARCH - DOOR) / SPEED;
/** Four places in a pen three blocks by four. */
const PLACES: [number, number][] = [[-0.85, -0.6], [0.95, -0.9], [-0.8, 1.4], [0.9, 1.2]];
const LAUNCH = (PAD - DOOR) / SPEED + 0.7, BANG = LAUNCH + 1.15;

const kindOf = (n: number): Kind => ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length];
/** How many of this kind came before the nth arrival. */
const before = (kind: Kind, n: number) => {
  const per = ORDER.filter((k) => k === kind).length, rounds = Math.floor(n / ORDER.length);
  return rounds * per + ORDER.slice(0, n - rounds * ORDER.length).filter((k) => k === kind).length;
};

export const yard: Act = {
  slug: 'govtech', start: EVERY * STAY + 0.4, still: EVERY * STAY + 2.6,
  play(stage, t, dt) {
    const latest = Math.floor(t / EVERY);
    const open = new Set<number>();
    let flash: 'on' | 'off' = 'off', pad = 0;

    const seen: Record<Kind, number> = { cow: 0, pig: 0, sheep: 0, creeper: 0 };
    for (const kind of Object.keys(seen) as Kind[]) seen[kind] = before(kind, Math.floor((t - SEEN) / EVERY) + 1);

    for (let n = latest; n > latest - STAY && n >= 0; n--) {
      const kind = kindOf(n), tau = t - n * EVERY;
      const { r, h } = SIZE[kind];
      const pen = PENS.find((p) => p.kind === kind);
      let x: number, y = 1, z: number, yaw: number, stride = 0, settled = 0;

      if (pen) {
        const [px, pz] = PLACES[before(kind, n) % PLACES.length];
        const gate = pen.gate + 0.5;
        const way: [number, number][] = [[DOOR, LANE], [gate, LANE], [gate, 2.6], [gate + px, 0.6 + pz]];
        const walk = along(way, tau * SPEED);
        ({ x, z, yaw } = walk);
        settled = tau - lengthOf(way) / SPEED;
        if (walk.done) yaw += Math.sin(t * 0.35 + n * 2) * 0.9;
        else {
          stride = tau * 9;
          if (tau > SEEN && z > 1.7 && Math.abs(x - gate) < 1.6) open.add(pen.gate);
        }
        // Out through the back of the world.
        const gone = EVERY * STAY - tau;
        if (gone < 0.8) for (let i = drizzle(60, dt); i > 0; i--) stage.emit(['portal_mote'], [x + jitter(0.7), 1 + Math.random() * 1.4, z + jitter(0.7)], [jitter(0.4), 0.6, jitter(0.4)], 0.7, 0.13, 0);
      } else {
        x = Math.min(PAD, DOOR + tau * SPEED); z = LANE; yaw = Math.PI / 2;
        if (x < PAD) stride = tau * 9;
        const up = tau - LAUNCH;
        if (up > -0.12 && up < 0.9) pad = Math.max(pad, ease((up + 0.12) * 9) * (1 - ease((up - 0.35) * 2)));
        if (up > 0) { x -= up * 4.6; y += up * 14.5 - up * up * 7; z -= up * 2; yaw += up * 5; }
        if (passes(tau, dt, LAUNCH)) stage.crumbs([PAD - 0.5, 1, LANE - 0.5], 'slime', 20);
        if (passes(tau, dt, BANG)) {
          for (let i = 0; i < 110; i++) {
            const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), s = 5 + Math.random() * 1.5;
            stage.emit([i % 3 ? 'spark_lime' : 'spark_gold', 'spark_5', 'spark_7'], [x, y + 1, z], [Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s], 0.9 + Math.random() * 0.4, 0.26, 3);
          }
        }
        if (tau > BANG) continue;
      }

      stage.mob(kind, { x, y, z, yaw, stride });
      if (tau < 0.7) for (let i = drizzle(50, dt); i > 0; i--) stage.emit(['portal_mote'], [DOOR + jitter(0.3), 1 + Math.random() * 2.4, LANE + jitter(0.9)], [0.6 + Math.random(), jitter(0.6), jitter(0.6)], 0.8, 0.14, 0);

      const since = tau - SEEN;
      if (since < 0) continue;
      if (since < 0.6) flash = 'on';
      // The box flies in wide and closes round the animal, then thins once it is penned.
      const loose = 1 + (1 - ease(since / 0.35)) * 1.1;
      const bad = kind === 'creeper';
      stage.box([x - r * loose, y + 0.03, z - r * loose], [x + r * loose, y + h * loose, z + r * loose], bad ? RED : YELLOW, 1 - ease((settled - 1) / 0.4));
      if (since > 0.2 && settled < 1.2 && tau < LAUNCH) stage.tag({ text: bad ? 'creeper, not on the list' : kind, tone: bad ? 'red' : 'yellow' }, [x, y + h + 0.25, z]);
      if (since > 0.2 && since < EVERY) stage.note({ text: bad ? 'creeper, not on the list' : kind, tone: bad ? 'red' : 'yellow' }, [Math.min(x, PAD - 3), y + h + 0.4, z]);
    }

    if (flash === 'on') for (const z of [3, 6]) stage.block('redstone_lamp_on', 15.5, 5.5, z + 0.5, 1.02, 0, true);
    for (const { gate } of PENS) {
      const cell: Vec3 = [gate, 1, GATE_Z];
      if (open.has(gate)) stage.swap(cell, ['gate_shut'], 'gate_open');
      else stage.swap(cell, ['gate_open'], 'gate_shut');
    }
    // A slime block on a sticky piston, out of sight until it is needed.
    if (pad > 0.02) for (const [sx, , sz] of SLIME) stage.block('slime_block', sx + 0.5, 0.5 + pad, sz + 0.5, 0.98);
    for (let i = drizzle(9, dt); i > 0; i--) stage.emit(['portal_mote'], [12.5 + jitter(0.9), 1.2 + Math.random() * 2.4, 5 + jitter(1)], [jitter(0.5), jitter(0.3), jitter(0.5)], 1.2, 0.11, 0);

    const row = (name: Kind): Tally => ({ name, count: String(seen[name]) });
    stage.tally('Animal detector', [row('cow'), row('pig'), row('sheep'), row('creeper')]);
  },
};
