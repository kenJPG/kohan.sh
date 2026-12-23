import { BALES, BENCH, FIELD } from '../island';
import type { Vec3 } from '../mat4';
import { along, clamp, drizzle, ease, jitter, lengthOf, mix, passes, typed, type Act } from '../stage';

// Kenneth asks for six hay bales. A bale is nine wheat, and the field holds
// exactly fifty-four, so the agent takes two rows a trip and crafts two bales.

const PER_BALE = 9;
const ROW = FIELD.x.length;
const WEST = FIELD.x[0] - 0.4, EAST = 0.9;

const FIRST = 2.4;
// One trip: into the row, along it, across, back along the next, craft, deliver.
const GO = 0.3, RUN = 1.35, SHIFT = 0.2, TO_BENCH = 0.4, CRAFT = 1.25, TO_STACK = 0.4, STACK = 0.7;
const TRIP = GO + RUN + SHIFT + RUN + TO_BENCH + CRAFT + TO_STACK + STACK;
const DONE = FIRST + TRIP * 3;
const REGROW = DONE + 3.4;
const LOOP = REGROW + 3.2;

const BENCH_SPOT: [number, number] = [BENCH[0] + 0.5, BENCH[2] + 1.7];
const STACK_SPOT: [number, number] = [5.4, 18.7];
/** Past the corner of the crafting table, not through it. */
const ROUND_BENCH: [number, number] = [3.5, BENCH[2] + 1.5];
const KENNETH: Vec3 = [7.6, -1, 19.6];

/** When each wheat is cut, in the order of FIELD.z then FIELD.x. */
const CUT = FIELD.z.map((_, row) => FIELD.x.map((x) => {
  const start = FIRST + Math.floor(row / 2) * TRIP + GO + (row % 2 ? RUN + SHIFT : 0);
  const f = (EAST - (x + 0.5)) / (EAST - WEST);
  return start + (row % 2 ? 1 - f : f) * RUN;
}));

type Spot = { x: number; z: number; yaw: number; running: boolean; doing: 'wait' | 'harvest' | 'craft' | 'deliver'; at: number };
function agentAt(t: number): Spot {
  const spot = (a: [number, number], b: [number, number], f: number, doing: Spot['doing'], at = 0, by: [number, number][] = []): Spot => {
    const way = [a, ...by, b], { x, z, yaw } = along(way, clamp(f) * lengthOf(way));
    return { x, z, yaw, running: true, doing, at };
  };
  const home: [number, number] = [5.2, 20.2];
  if (t < FIRST) return { x: home[0], z: home[1], yaw: 1.7, running: false, doing: 'wait', at: t };
  if (t >= DONE) return { x: STACK_SPOT[0], z: STACK_SPOT[1], yaw: 1.2, running: false, doing: 'wait', at: t - DONE };
  const trip = Math.floor((t - FIRST) / TRIP);
  let s = t - FIRST - trip * TRIP;
  const a = FIELD.z[trip * 2] + 0.5, b = FIELD.z[trip * 2 + 1] + 0.5;
  if (s < GO) return spot(trip ? STACK_SPOT : home, [EAST, a], s / GO, 'harvest', 0, trip && a > BENCH[2] ? [ROUND_BENCH] : []);
  if ((s -= GO) < RUN) return spot([EAST, a], [WEST, a], s / RUN, 'harvest');
  if ((s -= RUN) < SHIFT) return spot([WEST, a], [WEST, b], s / SHIFT, 'harvest');
  if ((s -= SHIFT) < RUN) return spot([WEST, b], [EAST, b], s / RUN, 'harvest');
  if ((s -= RUN) < TO_BENCH) return spot([EAST, b], BENCH_SPOT, s / TO_BENCH, 'craft', -1, b < BENCH[2] ? [[1.2, BENCH_SPOT[1]]] : []);
  if ((s -= TO_BENCH) < CRAFT) return { x: BENCH_SPOT[0], z: BENCH_SPOT[1], yaw: Math.PI, running: false, doing: 'craft', at: s };
  if ((s -= CRAFT) < TO_STACK) return spot(BENCH_SPOT, STACK_SPOT, s / TO_STACK, 'deliver', -1, [ROUND_BENCH]);
  s -= TO_STACK;
  return { x: STACK_SPOT[0], z: STACK_SPOT[1], yaw: Math.PI, running: false, doing: 'deliver', at: s };
}
/** When each bale goes on the stack. */
const STACKED = BALES.map((_, i) => FIRST + Math.floor(i / 2) * TRIP + TRIP - STACK + (i % 2 ? 0.45 : 0.12));
const CRAFTED = [0, 1, 2].map((trip) => FIRST + trip * TRIP + GO + RUN * 2 + SHIFT + TO_BENCH + CRAFT * 0.72);

const WHEAT = Array.from({ length: 8 }, (_, i) => `wheat_${i}`);

export const farm: Act = {
  slug: 'minecraft-agent', start: 0, still: FIRST + TRIP * 2 - 0.05, restarts: true,
  play(stage, time, dt, watched) {
    const t = time % LOOP;
    const agent = agentAt(t);

    // ── The field ──
    let cut = 0;
    FIELD.z.forEach((z, row) => FIELD.x.forEach((x, col) => {
      const when = CUT[row][col];
      const sweep = REGROW + (x - FIELD.x[0]) * 0.09 + row * 0.03;
      const age = t < when ? 7 : t < sweep ? -1 : Math.min(7, Math.floor((t - sweep) / 0.14));
      if (t >= when) cut += 1;
      const cell: Vec3 = [x, FIELD.y, z];
      if (age < 0) stage.swap(cell, WHEAT, 'air');
      else stage.swap(cell, ['air', ...WHEAT], WHEAT[age]);
      if (passes(t, dt, when)) stage.crumbs(cell, 'wheat_7', 5);
      if (t >= sweep && t < sweep + 0.9 && Math.random() < dt * 5) stage.emit(['glint'], [x + Math.random(), FIELD.y + Math.random() * 0.9, z + Math.random()], [0, 0.4, 0], 0.8, 0.13, 0);
      // It pops up, hangs for a beat, then chases whoever picked it.
      const f = (t - when) / 0.6;
      if (f > 0 && f < 1) {
        const pull = ease((f - 0.3) / 0.7);
        stage.sprite('item_wheat', mix(x + 0.5, agent.x, pull), mix(-0.6 + Math.sin(Math.min(1, f * 2) * Math.PI * 0.5) * 1.1, 0, pull), mix(z + 0.5, agent.z, pull), 0.5);
      }
    }));

    // ── The stack ──
    let stacked = 0;
    BALES.forEach((cell, i) => {
      const there = t >= STACKED[i] && t < REGROW + 0.3;
      if (t >= STACKED[i]) stacked += 1;
      if (there) stage.swap(cell, ['air'], 'hay');
      else stage.swap(cell, ['hay'], 'air');
      if (passes(t, dt, STACKED[i]) || passes(t, dt, REGROW + 0.3)) stage.crumbs(cell, 'hay', 12);
    });

    // ── Crafting: nine wheat in a three by three, which close into a bale ──
    const crafted = CRAFTED.filter((at) => t >= at).length * 2;
    if (agent.doing === 'craft' && agent.at >= 0) {
      const f = agent.at / CRAFT, close = ease((f - 0.45) / 0.25);
      const cx = BENCH[0] + 0.5, cy = 1.05, cz = BENCH[2] + 0.5;
      if (f < 0.72) for (let i = 0; i < PER_BALE; i++) {
        if (f < i * 0.04) continue;
        stage.sprite('item_wheat', cx + ((i % 3) - 1) * 0.5 * (1 - close), cy + (1 - Math.floor(i / 3)) * 0.5 * (1 - close), cz + 0.3, 0.5);
      } else {
        const pop = 0.5 + Math.sin(clamp((f - 0.72) / 0.28) * Math.PI) * 0.2;
        for (const side of [-0.5, 0.5]) stage.block('hay_block_side', cx + side * 0.9, cy, cz, pop, t * 3);
      }
    }
    for (const at of CRAFTED) if (passes(t, dt, at)) for (let i = 0; i < 22; i++) stage.emit(['spark_gold', 'spark_5', 'spark_7'], [BENCH[0] + 0.5, 1.05, BENCH[2] + 0.5], [jitter(3), jitter(3), jitter(3)], 0.55, 0.17, 0);

    // ── The two of them ──
    const sneak = t > DONE + 0.3 && t < DONE + 2.7 ? clamp(0.5 + Math.sin((t - DONE) * 15) * 2.5) : 0;
    const loaded = agent.doing === 'deliver' && t < STACKED[1 + 2 * Math.floor((t - FIRST) / TRIP)];
    const nod = agent.doing === 'wait' && t > 1.5 && t < 2.2 ? Math.abs(Math.sin((t - 1.5) * 9)) * 0.45 : 0;
    const chopping = agent.doing === 'harvest' || (agent.doing === 'craft' && agent.at > 0);
    stage.mob(loaded ? 'agent_carrying' : 'agent', {
      x: agent.x, y: -1 + nod, z: agent.z, yaw: agent.yaw, sneak,
      stride: agent.running ? t * 17 : 0, arm: chopping ? 0.9 + Math.sin(t * 24) * 0.7 : 0,
    });
    if (loaded) stage.block('hay_block_side', agent.x + Math.sin(agent.yaw) * 0.72, 0.24, agent.z + Math.cos(agent.yaw) * 0.72, 0.5, agent.yaw);
    if (watched) {
      const [x, y, z] = KENNETH;
      const wave = t < 1.9 || (t > DONE && !sneak && t < DONE + 0.4);
      stage.mob('kenneth', { x, y, z, yaw: -0.85, sneak, arm: wave ? 2.3 + Math.sin(t * 14) * 0.35 : 0 });
      if (sneak) for (let i = drizzle(6, dt); i > 0; i--) stage.emit(['glint'], [x + jitter(0.6), 0.1 + Math.random(), z + jitter(0.5)], [0, 0.4, 0], 0.8, 0.15, 0);
    }

    // ── Writing ──
    const beside: Vec3 = [KENNETH[0] - 0.4, 1.45, KENNETH[2]];
    if (t < FIRST + 0.5) stage.caption([{ text: 'Kenneth', tone: 'grey' }, { text: typed('get six hay bales', t - 0.3, 18) || ' ' }], beside);
    else if (t > DONE + 0.2 && t < REGROW) stage.caption([{ text: 'Kenneth', tone: 'grey' }, { text: 'ty!' }], beside);
    if (t > 0.3 && t < FIRST) stage.note({ text: `<Kenneth> ${typed('get six hay bales', t - 0.3, 18)}` }, beside);
    else if (t > DONE + 0.2 && t < REGROW) stage.note({ text: '<Kenneth> ty!' }, beside);
    const head: Vec3 = [agent.x, 1.2 + nod, agent.z];
    stage.watch([agent.x, 0, agent.z]);
    if (t > FIRST && t < DONE) {
      const held = cut - crafted * PER_BALE;
      const step = agent.doing === 'harvest' ? `picking wheat, ${held} of ${ROW * 2}`
        : agent.doing === 'craft' ? (agent.at < CRAFT * 0.72 ? `checked: ${ROW * 2} wheat` : 'crafted 2 hay bales') : 'delivering';
      const tone = agent.doing === 'craft' ? 'green' : 'white', over: Vec3 = agent.doing === 'craft' ? [BENCH_SPOT[0], 2.25, BENCH_SPOT[1]] : head;
      stage.tag({ text: step, tone }, over);
      stage.note({ text: agent.doing === 'deliver' ? `delivered ${stacked} of 6` : step, tone }, over);
    }
    stage.tally('Six hay bales', [
      { name: 'picked', count: `${cut}/54`, done: cut === 54 },
      { name: 'crafted', count: `${crafted}/6`, done: crafted === 6 },
      { name: 'delivered', count: `${stacked}/6`, done: stacked === 6 },
    ]);
  },
};
