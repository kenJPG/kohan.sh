import type { Tile } from '../blocks';
import type { ModelName } from '../entities';
import { STATIONS, STATION_Z, TABLE } from '../island';
import { along, clamp, drizzle, ease, jitter, lengthOf, mix, mod, passes, typed, type Act } from '../stage';

// Villagers with no job queue at the enchanting table. Each says what they do in
// their own words, the shelves turn it into a resume line, and they walk away
// with the outfit and a place to work, as villagers do when they find a job block.

const SLOT = 6.4;
const CROWD = 7;
const ROUND = SLOT * CROWD;
const SPEED = 2.3;

const LINES: Record<(typeof STATIONS)[number]['job'], { title: string; says: string; resume: string }> = {
  farmer: { title: 'Farmer', says: 'i plant wheat only lah', resume: 'Grew 54 wheat from seed to harvest' },
  librarian: { title: 'Librarian', says: 'i just like books lor', resume: 'Catalogued 300 enchanted books' },
  armorer: { title: 'Armorer', says: 'armour spoil, i fix', resume: 'Restored diamond armour after 40 raids' },
  cartographer: { title: 'Cartographer', says: 'i walk around a lot', resume: 'Mapped 12 biomes on foot' },
};

const PATH_Z = -2.5;
const COUNTER: [number, number] = [-4.6, -3];
/** The queue, nearest the table first. */
const QUEUE: [number, number][] = [[-6.5, PATH_Z], [-8, PATH_Z], [-9.5, PATH_Z]];
const GLYPHS: Tile[] = ['sga_a', 'sga_e', 'sga_k', 'sga_n', 'sga_o', 'sga_r'];
const TOP: [number, number, number] = [TABLE[0] + 0.5, TABLE[1] + 1.25, TABLE[2] + 0.5];

// Moments within one villager's turn at the table.
const ARRIVE = 0.9, SPEAK = 1, ENCHANT = 2.4, READY = 3.9, LEAVE = 5.3;

const between = (from: [number, number], to: [number, number], t: number) => {
  const go = along([from, to], t * SPEED);
  return { ...go, moving: !go.done };
};
/** Text part-way through being enchanted: the game's own scrambled lettering. */
const scrambled = (from: string, to: string, f: number) => {
  const n = Math.round(mix(from.length, to.length, f));
  return Array.from({ length: n }, (_, i) => (i / n < f * f ? to[i] ?? '' : '#%&@$?!=+*'[Math.floor(Math.random() * 10)])).join('');
};

export const library: Act = {
  slug: 'resumify', start: 20, still: SLOT * 3 + 4.6,
  play(stage, t, dt) {
    for (let k = 0; k < CROWD; k++) {
      const tau = mod(t + k * SLOT, ROUND);
      const turn = Math.floor(t / SLOT) - Math.floor(tau / SLOT);
      const station = STATIONS[mod(turn, STATIONS.length)];
      const { title, says, resume } = LINES[station.job];
      const bench: [number, number] = [station.x + 0.5, STATION_Z - 0.75];
      let pose = { x: 0, z: 0, yaw: 0, moving: false }, hop = 0, hired = true;

      if (tau < LEAVE) {
        // At the table.
        hired = tau > READY;
        pose = between(QUEUE[0], COUNTER, tau);
        if (!pose.moving) pose.yaw = tau > READY ? mix(1, 0.15, ease((tau - READY) * 4)) : 1;
        if (tau > READY) hop = Math.abs(Math.sin((tau - READY) * 7)) * 0.45 * (tau < READY + 0.9 ? 1 : 0);

        const given = ease((tau - ENCHANT + 0.5) / 0.5);
        const bob = Math.sin(t * 3) * 0.06;
        const [cx, cy, cz] = TOP;
        if (tau > ARRIVE * 0.5 && tau < READY) stage.sprite('item_paper', mix(pose.x + 0.45, cx, given), mix(1.9, cy + 0.75, given) + bob * given, mix(pose.z + 0.4, cz, given), 0.75);
        if (tau >= READY) {
          const taken = ease((tau - READY - 0.6) / 0.5);
          stage.sprite('item_enchanted_book', mix(cx, pose.x + 0.45, taken), mix(cy + 0.8, 1.9, taken), mix(cz, pose.z + 0.4, taken), 0.95);
        }
        if (tau > ENCHANT && tau < READY + 0.2) {
          // Letters leave the shelves and fall into the page.
          for (let i = 0; i < 30; i++) {
            const f = (tau - ENCHANT - i * 0.035) / 0.6;
            if (f <= 0 || f >= 1) continue;
            const a = (i * 2.4) % 6.3, sx = -8 + ((i * 3.7) % 8), sy = 1.5 + ((i * 1.3) % 2.6);
            const swirl = Math.sin(f * Math.PI) * 0.7;
            stage.sprite(GLYPHS[i % 6], mix(sx, cx, f) + Math.cos(a + f * 8) * swirl, mix(sy, cy + 0.8, f) + Math.sin(f * Math.PI) * 1.1, mix(-6.8, cz, f) + Math.sin(a + f * 8) * swirl, 0.42);
          }
        }
        if (passes(tau, dt, READY)) {
          for (let i = 0; i < 26; i++) stage.emit(['glint'], [pose.x + jitter(0.7), 1.4 + Math.random() * 1.7, pose.z + 0.2 + jitter(0.6)], [jitter(0.4), 0.5 + Math.random() * 0.6, jitter(0.4)], 1 + Math.random() * 0.8, 0.17, 0);
          for (let i = 0; i < 16; i++) stage.emit(['spark_gold', 'spark_5', 'spark_7'], [cx, cy + 0.8, cz], [jitter(2.4), jitter(2.4), jitter(2.4)], 0.6, 0.15, 0);
        }
        const above: [number, number, number] = [-3.4, 4.7, -3.2];
        if (tau > SPEAK && tau < ENCHANT + 0.3) stage.caption([{ text: 'No job yet', tone: 'grey' }, { text: typed(says, tau - SPEAK, 28) || ' ' }], above);
        else if (tau >= ENCHANT + 0.3 && tau < READY) stage.caption([{ text: 'Writing the resume', tone: 'grey' }, { text: scrambled(says, resume, (tau - ENCHANT - 0.3) / (READY - ENCHANT - 0.3)), tone: 'yellow' }], above);
        else if (tau >= READY) stage.caption([{ text: title, tone: 'green' }, { text: resume, tone: 'yellow' }], above);
        if (tau > SPEAK && tau < ENCHANT + 0.3) stage.note({ text: typed(says, tau - SPEAK, 28) }, above);
        else if (tau >= ENCHANT + 0.3) stage.note({ text: tau < READY ? scrambled(says, resume, (tau - ENCHANT - 0.3) / (READY - ENCHANT - 0.3)) : resume, tone: 'yellow' }, above);
      } else if (tau < SLOT * 3.1) {
        // Off to work, past the front of the table, then round behind the job block.
        const way: [number, number][] = [COUNTER, [-3.6, PATH_Z + 0.1], [bench[0], PATH_Z + 0.1], bench];
        const walk = along(way, (tau - LEAVE) * SPEED * 1.1);
        pose = { ...walk, moving: !walk.done };
        if (walk.done) {
          pose.yaw = 0;
          hop = Math.max(0, Math.sin(t * 6 + k)) * 0.1;
          for (let i = drizzle(2.5, dt); i > 0; i--) stage.emit(['glint'], [pose.x + jitter(0.6), 2 + Math.random(), pose.z + jitter(0.4)], [0, 0.3, 0], 1, 0.14, 0);
        }
        stage.tag({ text: title, tone: 'green' }, [pose.x, 3.55 + hop, pose.z]);
      } else {
        // Home the long way, behind the library, and back into the queue in plain clothes.
        const way: [number, number][] = [bench, [station.x + 0.5, PATH_Z], [7.2, -3.6], [7.2, -9.4], [-10.4, -9.4], [-10.6, -4.6], [-11.4, -3], QUEUE[2]];
        const arriveAt = SLOT * (CROWD - 2);
        const speed = lengthOf(way) / (arriveAt - SLOT * 3.1);
        if (tau < arriveAt) {
          pose = { ...along(way, (tau - SLOT * 3.1) * speed), moving: true };
          hired = pose.z > -8.8 && pose.x > 0;
        } else {
          hired = false;
          const place = tau < SLOT * (CROWD - 1) ? 1 : 0;
          const since = tau - (place ? arriveAt : SLOT * (CROWD - 1));
          pose = between(QUEUE[place + 1], QUEUE[place], since);
          if (!pose.moving) { pose.yaw = 0.95 + Math.sin(t * 0.9 + k) * 0.5; hop = 0; }
        }
      }
      const model = (hired ? `villager_${station.job}` : 'villager_none') as ModelName;
      stage.mob(model, { x: pose.x, y: 1 + hop, z: pose.z, yaw: pose.yaw, stride: pose.moving ? tau * 11 : 0, size: 1.15 });
    }

    // The table's book, which opens for whoever is next.
    const here = mod(t, SLOT);
    const open = clamp(ease((here - 0.4) * 2) * (1 - ease((here - LEAVE) * 2)));
    stage.mob('book', { x: TOP[0], y: TOP[1] - 1.1 + Math.sin(t * 2) * 0.05, z: TOP[2], pitch: -0.7, yaw: -0.2 + Math.sin(t * 0.6) * 0.3, wings: open });
    for (let i = drizzle(5, dt); i > 0; i--) {
      const x = -8 + Math.random() * 7;
      stage.emit([GLYPHS[Math.floor(Math.random() * 6)]], [x, 2 + Math.random() * 2, -6.7], [(TOP[0] - x) * 0.7, 0.1, 1.9], 1.3, 0.2, 0.4);
    }
  },
};
