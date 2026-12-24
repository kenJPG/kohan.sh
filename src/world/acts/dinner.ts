import type { ModelName } from '../entities';
import { CAKE, DOOR, JUKEBOX, SEATS } from '../island';
import type { Tile } from '../blocks';
import { along, clamp, drizzle, ease, jitter, lengthOf, passes, type Act } from '../stage';

// The end-of-semester dinner. Every guest shows a ticket at the gate. One in
// five turns up with a ticket that has already been used, and is sent home.

const EVERY = 2.7;
const SPEED = 3;
const FACES = ['ana', 'ravi', 'mei', 'bo', 'jo'] as const;
const ROUND = 5, CHEAT = 3;
const NOTES: Tile[] = ['note_lime', 'note_sky', 'note_orange', 'note_pink'];

const START: [number, number] = [9.6, 21];
const GATE: [number, number] = [14.7, 21];
const ARRIVE = lengthOf([START, GATE]) / SPEED;
const SCAN = ARRIVE + 0.15, KNOWN = SCAN + 0.75, GO = KNOWN + 0.35;
/** Seats are free again after this many arrivals. */
const STAY = 12;
const FIRST_TICKET = 412;
/** The seat in front of the cake that gets eaten. */
const HUNGRY = SEATS.findIndex(([x, z]) => Math.floor(x) === CAKE[0] && Math.floor(z) === CAKE[2] - 1);

const cheats = (n: number) => n % ROUND === CHEAT;
/** Honest guests who came before the nth. */
const before = (n: number) => n - Math.floor((n + ROUND - 1 - CHEAT) / ROUND);
const ticket = (n: number) => FIRST_TICKET + before(cheats(n) ? n - 1 : n);

export const dinner: Act = {
  slug: 'nus-college-club', start: EVERY * 11 + 0.3, still: EVERY * 14 + KNOWN + 0.2,
  play(stage, t, dt) {
    const latest = Math.floor(t / EVERY);
    let open = false, lit = false;
    for (let n = latest; n >= 0 && n > latest - STAY - 1; n--) {
      const tau = t - n * EVERY;
      const who = FACES[(n * 3) % FACES.length];
      const cheat = cheats(n);
      const vanish = (x: number, z: number) => { for (let i = drizzle(60, dt); i > 0; i--) stage.emit(['portal_mote'], [x + jitter(0.5), -1 + Math.random() * 1.9, z + jitter(0.5)], [jitter(0.3), 0.6, jitter(0.3)], 0.7, 0.13, 0); };
      if (tau < 0.4) vanish(...START);

      if (tau < GO) {
        // Up to the gate, ticket out.
        const walk = along([START, GATE], tau * SPEED);
        const known = tau > KNOWN;
        const shake = cheat && known ? Math.sin((tau - KNOWN) * 26) * 0.35 : 0;
        const held = ease((tau - ARRIVE + 0.4) / 0.4);
        stage.mob(who as ModelName, { x: walk.x, y: -1 + (!cheat && known ? Math.sin(clamp((tau - KNOWN) / 0.35) * Math.PI) * 0.35 : 0), z: walk.z, yaw: walk.yaw + shake, stride: walk.done ? 0 : tau * 11, arm: held * 1.5 });
        if (held > 0) stage.sprite('item_paper', walk.x + 0.55, 0.4, walk.z + 0.33, 0.5 * held);
        if (tau > SCAN && tau < KNOWN) {
          // A red line down the ticket, and back.
          const y = 0.4 + Math.cos(((tau - SCAN) / (KNOWN - SCAN)) * Math.PI * 2) * 0.28;
          stage.box([walk.x + 0.5, y, walk.z - 0.05], [walk.x + 0.62, y, walk.z + 0.71], [1, 0.2, 0.15]);
        }
        if (passes(tau, dt, KNOWN)) for (let i = 0; i < 16; i++) stage.emit([cheat ? 'spark_red' : 'spark_lime', 'spark_5', 'spark_7'], [walk.x + 0.6, 0.6, walk.z + 0.4], [jitter(2.2), jitter(2.2), jitter(2.2)], 0.5, 0.16, 0);
        if (tau > ARRIVE * 0.75) {
          const line = tau < KNOWN ? { text: 'checking' } : cheat ? { text: 'already used', tone: 'red' as const } : { text: 'checked in', tone: 'green' as const };
          stage.caption([{ text: `Ticket ${ticket(n)}`, tone: 'grey' }, line], [DOOR.x + 0.5, 5.4, 20.5]);
          stage.note({ ...line, text: `Ticket ${ticket(n)}: ${line.text}` }, [DOOR.x + 0.5, 5.4, 20.5]);
        }
        if (known && !cheat) { open = true; lit = true; }
        continue;
      }

      if (cheat) {
        // Home again, on the other side of the path.
        const way: [number, number][] = [GATE, [13.8, 22.1], [9.6, 22.1]];
        const walk = along(way, (tau - GO) * SPEED * 0.8);
        if (walk.done) continue;
        if (walk.x < 11) vanish(walk.x, walk.z);
        stage.mob(who as ModelName, { ...walk, y: -1, sneak: 1, stride: tau * 9 });
        continue;
      }

      // In through the gate, along the aisle, and round to a seat.
      const [sx, sz] = SEATS[before(n) % SEATS.length];
      const aisle = 20.6;
      const way: [number, number][] = [GATE, [17.4, 20.9], ...(sz < 20 ? [[18.3, 19.6], [18.3, 16.4], [sx, 16.4]] : [[sx, aisle]]) as [number, number][], [sx, sz]];
      const walk = along(way, (tau - GO) * SPEED);
      if (tau < GO + 1.1) open = true;
      const left = STAY * EVERY - tau;
      if (left < 0) continue;
      if (left < 0.8) vanish(sx, sz);
      // Up onto the bench for the last step.
      const up = ease((walk.z - Math.floor(sz) + 0.35) / 0.3) * (Math.abs(walk.x - sx) < 0.4 ? 0.5 : 0);
      if (!walk.done) { stage.mob(who as ModelName, { ...walk, y: -1 + up, stride: tau * 11 }); continue; }
      // Somebody could not wait. It stays that way.
      if (before(n) % SEATS.length === HUNGRY && tau > GO + lengthOf(way) / SPEED + 1.6) stage.swap(CAKE, ['cake'], 'cake_bitten');
      const cheer = Math.max(0, Math.sin(t * 1.4 + n * 2.1));
      stage.mob(`${who}_seated` as ModelName, { x: sx, y: -0.44 + Math.max(0, Math.sin(t * 6.4 + n)) * 0.06, z: sz + 0.05, yaw: Math.sin(t * 0.8 + n * 1.7) * 0.45, arm: cheer * cheer * 2.2 });
    }

    for (const z of DOOR.z) stage.swap([DOOR.x, -1, z], open ? ['spruce_gate_shut'] : ['spruce_gate_open'], open ? 'spruce_gate_open' : 'spruce_gate_shut');
    if (lit) for (const [x, y, z] of DOOR.lamps) stage.block('redstone_lamp_on', x + 0.5, y + 0.5, z + 0.5, 1.02, 0, true);
    for (let i = drizzle(3, dt); i > 0; i--) stage.emit([NOTES[Math.floor(Math.random() * 4)]], [JUKEBOX[0] + 0.5 + jitter(0.3), JUKEBOX[1] + 1.3, JUKEBOX[2] + 0.5], [jitter(0.3), 1.1, jitter(0.2)], 1.5, 0.24, 0);

    // Counted at the moment the gate knows.
    const settled = Math.floor((t - KNOWN) / EVERY) + 1;
    stage.tally('Dinner', [{ name: 'checked in', count: String(before(settled)) }, { name: 'turned away', count: String(settled - before(settled)) }]);
  },
};
