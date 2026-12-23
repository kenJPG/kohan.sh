import type { Tile } from '../blocks';
import { RUNWAY, TOWER_TOP } from '../island';
import type { Vec3 } from '../mat4';
import { clamp, drizzle, ease, jitter, mix, mod, passes, typed, type Act, type Stage } from '../stage';

// Three pilots fly the same circuit on elytra, a third of a lap apart. Every six
// seconds one calls for the runway: the call drifts to the tower as notes, comes
// out as text, and the pilot lands on it.

const LAP = 18;
const SLOT = LAP / 3;
const PILOTS = [
  { model: 'parrot', name: 'Parrot one', call: 'parrot one', at: 0 },
  { model: 'bee', name: 'Bee two', call: 'bee two', at: SLOT },
  { model: 'phantom', name: 'Phantom three', call: 'phantom three', at: SLOT * 2 },
] as const;
const NOTES: Tile[] = ['note_lime', 'note_sky', 'note_orange', 'note_pink'];

const TOUCHDOWN = 0, STOPPED = 1.7, LAUNCH = 2.9;
/** Seconds since touchdown, then where. */
const CIRCUIT: [number, number, number, number][] = [
  [0, 21, 8, -12.5], [STOPPED, 9.5, 8, -12.5], [LAUNCH, 8.5, 8, -12.5],
  [3.9, 5.6, 13, -12.8], [5.2, 2.6, 17.4, -15.6], [6.8, 4, 18.6, -22.4], [8.6, 10.5, 18.2, -25.6],
  [10.4, 17.6, 17.4, -24.6], [12, 21.8, 16.4, -21], [13.6, 24.6, 15, -16.4], [15.2, 25.6, 12.9, -13.2],
  [16.6, 24, 10.3, -12.5], [18, 21, 8, -12.5],
];

function circuit(tau: number): Vec3 {
  let i = 0;
  while (i < CIRCUIT.length - 2 && tau >= CIRCUIT[i + 1][0]) i += 1;
  const [t0, ...a] = CIRCUIT[i], [t1, ...b] = CIRCUIT[i + 1];
  const before = CIRCUIT[Math.max(0, i - 1)], after = CIRCUIT[Math.min(CIRCUIT.length - 1, i + 2)];
  const s = clamp((tau - t0) / (t1 - t0));
  if (t1 <= LAUNCH) return a.map((v, k) => mix(v, b[k], i ? s : 1 - (1 - s) ** 2)) as Vec3;
  // A smooth curve through the points, by Hermite interpolation.
  const h = t1 - t0, s2 = s * s, s3 = s2 * s;
  return a.map((p, k) => {
    const m0 = t0 <= LAUNCH ? (k === 1 ? 2.5 : 0) : (b[k] - (before[k + 1] as number)) / (t1 - before[0]);
    const m1 = ((after[k + 1] as number) - p) / (after[0] - t0);
    return (2 * s3 - 3 * s2 + 1) * p + (s3 - 2 * s2 + s) * h * m0 + (3 * s2 - 2 * s3) * b[k] + (s3 - s2) * h * m1;
  }) as Vec3;
}

/** A string of notes on its way from one place to another. */
function voice(stage: Stage, from: Vec3, to: Vec3, s: number): void {
  const N = 9, TRAVEL = 1;
  for (let i = 0; i < N; i++) {
    const f = (s - i * 0.13) / TRAVEL;
    if (f <= 0 || f >= 1) continue;
    const sway = Math.sin(f * 9 + i * 2) * 0.35;
    stage.sprite(NOTES[i % 4], mix(from[0], to[0], f), mix(from[1], to[1], f) + Math.sin(f * Math.PI) * 1.4 + sway, mix(from[2], to[2], f), 0.62);
  }
}

export const airfield: Act = {
  slug: 'raid', start: 0, still: 5.4,
  play(stage, t, dt) {
    const slot = mod(t, SLOT);
    for (const [i, x] of RUNWAY.x.entries()) {
      // Approach lights run ahead of the pilot, then stay on until the roll is over.
      const lit = slot < 1.4 || slot > 3.6 + i * 0.12;
      if (lit) for (const z of RUNWAY.z) stage.block('redstone_lamp_on', x + 0.5, RUNWAY.y + 0.52, z + 0.5, 1.02, 0, true);
    }

    for (const pilot of PILOTS) {
      const tau = mod(t + pilot.at, LAP);
      const [x, y, z] = circuit(tau);
      const airborne = tau > LAUNCH;
      let head: Vec3 = [x, y + 2.3, z];
      if (airborne) {
        const next = circuit(Math.min(LAP - 0.001, tau + 0.08)), last = circuit(Math.max(LAUNCH, tau - 0.08));
        const [dx, dy, dz] = next.map((v, k) => v - last[k]);
        const further = circuit(Math.min(LAP - 0.001, tau + 0.7));
        const yaw = Math.atan2(dx, dz), turn = Math.atan2(further[0] - x, further[2] - z) - yaw;
        const climb = Math.atan2(dy, Math.hypot(dx, dz));
        // Out of the launch the body tips forward; over the threshold it stands up to land.
        const prone = ease((tau - LAUNCH) / 0.7) * (1 - ease((tau - 17.3) / 0.7));
        stage.mob(pilot.model, {
          x, y: y - 0.55 * prone, z, yaw: tau < LAUNCH + 0.3 ? -Math.PI / 2 : yaw,
          pitch: (Math.PI / 2 - climb * 0.8) * prone, roll: clamp(-Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.1, -0.75, 0.75) * prone,
          wings: Math.max(prone, ease((tau - 17) / 0.5)), size: 1.4,
        });
        head = [x, y + 1.7, z];
        if (tau < LAUNCH + 1.7) {
          stage.sprite('item_firework_rocket', x - 0.3, y + 0.5, z + 0.7, 0.4);
          for (let i = drizzle(70, dt); i > 0; i--) stage.emit(['spark_1', 'spark_3', 'spark_5', 'spark_7'], [x + jitter(0.2), y - 0.2, z + jitter(0.2)], [jitter(0.5), -1.6 + jitter(0.5), jitter(0.5)], 0.9 + Math.random() * 0.5, 0.17, 1);
        }
      } else {
        const rolling = 1 - tau / STOPPED;
        const salute = tau > STOPPED + 0.15 && tau < LAUNCH - 0.25;
        stage.mob(pilot.model, { x, y, z, yaw: salute ? 0.4 : -Math.PI / 2, stride: rolling > 0 ? tau * 15 : 0, arm: salute ? 2.6 : 0, wings: ease(rolling * 2), size: 1.4 });
        if (rolling > 0.35) for (let i = drizzle(26, dt); i > 0; i--) stage.emit(['generic_7', 'generic_5', 'generic_3', 'generic_1'], [x + 0.4, y + 0.1, z + jitter(0.4)], [1 + jitter(0.4), 0.7, jitter(0.5)], 0.6, 0.2, 0);
      }
      if (passes(tau, dt, TOUCHDOWN + 0.02) || passes(tau, dt, LAUNCH)) stage.crumbs([x - 0.5, 7.6, z - 0.5], 'gray', 14);

      if (tau < LAP - SLOT) continue;
      // This pilot is next in.
      const s = tau - (LAP - SLOT);
      if (s < 2.4) voice(stage, head, TOWER_TOP, s);
      else voice(stage, TOWER_TOP, head, s - 2.7);
      stage.tag({ text: pilot.name }, [head[0], head[1] + 0.5, head[2]]);
      stage.caption([
        { text: typed(`${pilot.call}, final, runway two seven`, s - 0.7), tone: 'white' },
        { text: typed(`${pilot.call}, cleared to land`, s - 2.9), tone: 'yellow' },
      ], [TOWER_TOP[0], TOWER_TOP[1] + 0.7, TOWER_TOP[2]]);
      stage.note(s < 2.9
        ? { text: typed(`${pilot.call}, final, runway two seven`, s - 0.7) }
        : { text: typed(`${pilot.call}, cleared to land`, s - 2.9), tone: 'yellow' },
      [TOWER_TOP[0], TOWER_TOP[1] + 0.7, TOWER_TOP[2]]);
    }
    // The controller, up in the cab.
    stage.mob('ana', { x: 10.5, y: 16, z: -17.7, yaw: 0.5 + Math.sin(t * 0.7) * 0.5, arm: slot > 2.6 && slot < 4.4 ? 2.2 : 0 });
  },
};
