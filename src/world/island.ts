import { AIR, id } from './blocks';
import { Grid, MIN, SIZE, noise } from './grid';

// Six islands: the village in the middle, the airfield above and behind it, the
// sorting yard to the right, the farm in front with the dinner beside it, and
// Bifrost behind, over a wooden bridge. One railway joins the lower three.

export interface Landmark {
  /** Matches the id of the section on the page. */
  slug: string;
  /** Where the name tag floats. */
  at: [number, number, number];
  /** Where someone on foot would stand to look at it. */
  spot: [x: number, z: number];
}

export const LANDMARKS: Landmark[] = [
  { slug: 'minecraft-agent', at: [-1, 1.6, 19], spot: [1, 19] },
  { slug: 'nus-college-club', at: [21, 3, 19], spot: [19, 20] },
  { slug: 'resumify', at: [-3, 6.9, -4], spot: [-3, -1] },
  { slug: 'raid', at: [10.5, 21.6, -18.5], spot: [10.5, -14] },
  { slug: 'bifrost', at: [-17, 11.6, -23], spot: [-15, -17] },
  { slug: 'govtech', at: [21, 3.6, 3], spot: [20, 5] },
];

export interface Shot {
  target: [number, number, number];
  yaw: number;
  pitch: number;
  /** Width and height, in blocks, that must stay in frame. */
  size: [number, number];
}
/** The opening view of everything. */
export const WIDE: Shot = { target: [6.8, 1.5, 0], yaw: 0.3, pitch: 0.42, size: [52.5, 47.5] };
/** Where the camera flies for each story on the page. */
export const SHOTS: Record<string, Shot> = {
  raid: { target: [14.2, 14.4, -15], yaw: 0.55, pitch: 0.22, size: [24, 22] },
  resumify: { target: [-1, 2.7, -3], yaw: 0.1, pitch: 0.24, size: [15, 11] },
  govtech: { target: [21, 1.5, 3], yaw: 0.42, pitch: 0.5, size: [16.6, 13] },
  bifrost: { target: [-16.2, 7.9, -21], yaw: 0.12, pitch: 0.24, size: [18.8, 13] },
  'nus-college-club': { target: [19, 0.7, 20], yaw: -0.2, pitch: 0.42, size: [20, 13] },
  'minecraft-agent': { target: [1, 0, 18.4], yaw: 0.14, pitch: 0.46, size: [16.4, 12] },
};

// ── Places the acts and the builder both need ─────────────────────────────

/** Runway lamps, in the order a landing pilot passes them. */
export const RUNWAY = { y: 7, z: [-15, -11], x: Array.from({ length: 12 }, (_, i) => 23 - i * 2) };
export const TOWER_TOP: [number, number, number] = [10.5, 20.4, -18.5];
/** Gates, left to right, and the kind of animal kept behind each. */
export const PENS = [{ kind: 'cow', gate: 17 }, { kind: 'pig', gate: 21 }, { kind: 'sheep', gate: 25 }] as const;
export const GATE_Z = 3;
export const SLIME: [number, number, number][] = [[28, 0, 4], [28, 0, 5]];
/** Nine wide and six deep: 54 wheat, which is six hay bales exactly. */
export const FIELD = { y: -1, x: [-9, -8, -7, -6, -5, -4, -3, -2, -1], z: [16, 17, 18, 20, 21, 22] };
export const BENCH: [number, number, number] = [2, -1, 19];
/** The six bales, in the order the agent stacks them. */
export const BALES: [number, number, number][] = [[4, -1, 17], [5, -1, 17], [6, -1, 17], [4, 0, 17], [5, 0, 17], [6, 0, 17]];
export const TABLE: [number, number, number] = [-3, 1, -4];
/** Where each trade works, left to right. */
export const STATIONS = [
  { job: 'farmer', block: 'composter', x: 0 }, { job: 'librarian', block: 'lectern', x: 2 },
  { job: 'armorer', block: 'blast_furnace', x: 4 }, { job: 'cartographer', block: 'cartography_table', x: 6 },
] as const;
export const STATION_Z = -1;

/** The film set: a seven by seven floor whose far left corner is SET, seen from +z. */
export const SET = { x: -23, y: 4, z: -25, wide: 7, tall: 7 };
/** The observer that takes the pictures, and where on the wall they are hung. */
export const LENS: [number, number, number] = [-22, 6, -17];
export const FRAMES: [number, number, number][] = [[-11.7, 8.75, -22.94], [-9.3, 8.75, -22.94], [-11.7, 6.35, -22.94], [-9.3, 6.35, -22.94]];

type Prop = [block: string, i: number, j: number, k: number, i1?: number, j1?: number, k1?: number];
export interface Scene { name: string; sky: [number, number, number]; floor: (n: number) => string; props: Prop[] }
export const SCENES: Scene[] = [
  { name: 'Desert', sky: [0.62, 0.79, 1], floor: () => 'sand', props: [
    ['cactus', 0, 1, 1, 0, 3, 1], ['cactus', 6, 1, 0, 6, 2, 0], ['sandstone', 3, 1, 0, 4, 1, 0], ['sandstone', 3, 2, 0],
    ['dead_bush', 1, 1, 0], ['dead_bush', 6, 1, 3], ['dead_bush', 0, 1, 5]] },
  { name: 'Snowy taiga', sky: [0.72, 0.82, 0.96], floor: (n) => (n < 0.16 ? 'ice' : 'snow'), props: [
    ['spruce_leaves', 0, 2, 0, 2, 2, 2], ['spruce_leaves', 0, 3, 1, 2, 3, 1], ['spruce_leaves', 1, 3, 0, 1, 3, 2], ['spruce_leaves', 0, 4, 1, 2, 4, 1], ['spruce_leaves', 1, 4, 0, 1, 4, 2], ['spruce_leaves', 1, 5, 1, 1, 6, 1], ['spruce_log', 1, 1, 1, 1, 4, 1],
    ['spruce_leaves', 5, 2, 0, 6, 2, 0], ['spruce_leaves', 6, 2, 1], ['spruce_leaves', 6, 3, 0], ['spruce_log', 6, 1, 0, 6, 2, 0]] },
  { name: 'The Nether', sky: [0.24, 0.05, 0.05], floor: (n) => (n < 0.3 ? 'netherrack' : 'nylium'), props: [
    ['wart', 4, 4, 0, 6, 4, 2], ['wart', 5, 5, 0, 5, 5, 2], ['wart', 4, 5, 1, 6, 5, 1], ['wart', 6, 3, 2], ['shroomlight', 4, 4, 1], ['shroomlight', 5, 4, 2], ['crimson_stem', 5, 1, 1, 5, 4, 1],
    ['netherrack', 0, 1, 0, 1, 1, 0], ['netherrack', 0, 1, 1], ['netherrack', 0, 2, 0], ['crimson_roots', 0, 1, 4], ['crimson_roots', 6, 1, 4], ['crimson_roots', 2, 1, 0]] },
  { name: 'The End', sky: [0.09, 0.05, 0.13], floor: () => 'end_stone', props: [
    ['obsidian', 0, 1, 0, 1, 5, 1], ['purpur_pillar', 6, 1, 1, 6, 3, 1], ['purpur_pillar', 4, 1, 1, 4, 3, 1], ['purpur', 4, 4, 1, 6, 4, 1], ['end_stone', 3, 1, 0]] },
  { name: 'Mushroom fields', sky: [0.6, 0.78, 1], floor: () => 'mycelium', props: [
    ['mushroom_cap', 0, 4, 0, 2, 4, 2], ['mushroom_cap', 0, 3, 0, 0, 3, 2], ['mushroom_cap', 2, 3, 0, 2, 3, 2], ['mushroom_cap', 1, 3, 0], ['mushroom_cap', 1, 3, 2], ['mushroom_stem', 1, 1, 1, 1, 3, 1],
    ['mushroom_cap', 6, 2, 0], ['mushroom_stem', 6, 1, 0], ['red_mushroom', 4, 1, 0], ['red_mushroom', 6, 1, 3], ['red_mushroom', 0, 1, 5]] },
];
/** Every block a scene may use. */
export const SCENERY = ['air', 'ice', 'snow', 'nylium', 'netherrack', ...new Set(SCENES.flatMap((s) => [s.floor(1), ...s.props.map(([b]) => b)]))];
const plans = SCENES.map((scene) => {
  const plan = new Map<string, string>();
  for (const [block, i, j, k, i1 = i, j1 = j, k1 = k] of scene.props) {
    for (let a = i; a <= i1; a++) for (let b = j; b <= j1; b++) for (let c = k; c <= k1; c++) plan.set(`${a},${b},${c}`, block);
  }
  return plan;
});
/** The block a scene has at a place on the set; j = 0 is the floor. */
export const scenery = (scene: number, i: number, j: number, k: number): string =>
  j === 0 ? SCENES[scene].floor(noise(i, k, scene)) : plans[scene].get(`${i},${j},${k}`) ?? 'air';

/** Where tickets are checked, and the seats beyond in the order they fill. */
export const DOOR = { x: 16, z: [20, 21], lamps: [[16, 3, 20], [16, 3, 21]] as [number, number, number][] };
export const SEATS: [number, number][] = [17.2, 22.2].flatMap((z) => [20, 21.6, 23.2, 24.8, 26.4].map((x): [number, number] => [x, z]));
export const JUKEBOX: [number, number, number] = [27, -1, 20];

/** Every rail in riding order. The line drops two blocks to the farm and climbs back. */
export function railway(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let x = -10; x < 28; x++) out.push([x, 1, 8]);
  for (let z = 8; z < 11; z++) out.push([28, 1, z]);
  for (let x = 28; x > 11; x--) out.push([x, 1, 11]);
  for (let z = 11; z < 14; z++) out.push([11, 1, z]);
  for (let x = 11; x > -10; x--) out.push([x, x === 11 ? 1 : x === 10 ? 0 : -1, 14]);
  for (let z = 14; z > 8; z--) out.push([-10, z >= 13 ? -1 : z === 12 ? 0 : 1, z]);
  return out;
}

export function buildIsland(): Grid {
  const g = new Grid();
  const put = (name: string, x: number, y: number, z: number) => g.set(x, y, z, id(name));
  const fill = (name: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(name, x, y, z);
  };

  // ── Ground: grass over a tapering root of stone ──
  const lump = (cx: number, cz: number, rx: number, rz: number, top: number, depth: number) => {
    for (let x = MIN[0]; x < MIN[0] + SIZE[0]; x++) {
      for (let z = MIN[2]; z < MIN[2] + SIZE[2]; z++) {
        // Cubed, not squared: a rounded rectangle has more room to build on than an ellipse.
        const d = Math.cbrt(Math.abs((x - cx) / rx) ** 3 + Math.abs((z - cz) / rz) ** 3) + (noise(x, z) - 0.5) * 0.1;
        if (d > 1) continue;
        const reach = Math.max(1, Math.round((1 - d * d) * depth + noise(x, z, 7) * 2.4));
        for (let i = 0; i <= reach; i++) {
          const y = top - i;
          if (i === 0) put('grass', x, y, z);
          else if (i < 3) put('dirt', x, y, z);
          else {
            const n = noise(x, y, z);
            put(n < 0.05 ? 'coal_ore' : n < 0.075 ? 'gold_ore' : n < 0.095 ? 'redstone_ore' : i > 6 ? 'deepslate' : 'stone', x, y, z);
          }
        }
      }
    }
  };
  lump(-2, 0, 11.5, 11, 0, 9);
  lump(13, -17, 14.5, 7.5, 7, 7);
  lump(21, 4.5, 9.5, 8, 0, 7);
  lump(-0.5, 19.5, 10.5, 7, -2, 7);
  lump(21, 20.5, 10, 5.8, -2, 5);
  lump(-12.5, -5, 4.4, 3.4, 0, 3);
  lump(-16, -21.4, 9.4, 6.4, 4, 5);

  // Three diamonds, all low on the underside.
  for (const [x, z] of [[-3, 2], [1, -2], [2, 3]]) put('diamond_ore', x, -6, z);
  put('bedrock', -2, -9, 0);

  // ── RSAF: a runway, a control tower and a parked jet ──
  fill('gray', 1, 7, -14, 24, 7, -12);
  for (let x = 4; x < 23; x += 4) fill('white', x, 7, -13, x + 1, 7, -13);
  put('white', 24, 7, -14); put('white', 24, 7, -12);
  for (const x of RUNWAY.x) for (const z of RUNWAY.z) put('lamp_off', x, 7, z);
  fill('white', 9, 8, -20, 11, 14, -18);
  for (const y of [9, 12]) fill('red', 9, y, -20, 11, y, -18);
  fill('gray', 8, 15, -21, 12, 15, -17);
  fill('glass', 8, 16, -21, 12, 17, -17);
  fill('air', 9, 16, -20, 11, 17, -18);
  for (const [x, z] of [[8, -21], [12, -21], [8, -17], [12, -17]]) fill('gray', x, 16, z, x, 17, z);
  fill('gray', 8, 18, -21, 12, 18, -17);
  put('note_block', 10, 19, -19);
  fill('smooth_stone', 15, 7, -21, 22, 7, -17);

  // ── Resumify: a library, an enchanting table, and four workplaces ──
  fill('spruce', -9, 0, -8, 0, 0, -5);
  for (const x of [-9, 0]) for (const z of [-8, -5]) fill('log', x, 1, z, x, 4, z);
  fill('bookshelf', -8, 1, -8, -1, 3, -8);
  fill('planks', -8, 4, -8, -1, 4, -8); fill('planks', -8, 4, -5, -1, 4, -5);
  for (const x of [-9, 0]) { fill('bookshelf', x, 1, -7, x, 2, -6); fill('glass', x, 3, -7, x, 4, -6); }
  for (let i = 0; i < 3; i++) fill('bricks', -10 + i, 5 + i, -9 + Math.min(i, 1), 1 - i, 5 + i, -4 - Math.min(i, 1));
  fill('path', -12, 0, -3, 8, 0, -2);
  fill('stone_bricks', -4, 0, -5, -2, 0, -4);
  put('enchanting_table', ...TABLE);
  for (const s of STATIONS) put(s.block, s.x, 1, STATION_Z);

  // ── NUS College: a ticket gate, and the end-of-semester dinner behind it ──
  fill('spruce', 9, -2, 20, 13, -2, 21);
  fill('path', 14, -2, 20, 17, -2, 21);
  fill('spruce', 18, -2, 17, 28, -2, 23);
  for (let z = 17; z <= 24; z++) if (!DOOR.z.includes(z)) put('spruce_rail_z', DOOR.x, -1, z);
  for (const z of [19, 22]) fill('spruce_post', DOOR.x, -1, z, DOOR.x, 2, z);
  fill('spruce', DOOR.x, 3, 19, DOOR.x, 3, 22);
  for (const cell of DOOR.lamps) put('lamp_off', ...cell);
  for (const z of DOOR.z) put('spruce_gate_shut', DOOR.x, -1, z);
  put('lectern', 14, -1, 18);
  for (const z of [18, 23]) {
    fill('table', 19, -1, z, 27, -1, z);
    fill('spruce_slab', 19, -1, z - 1, 27, -1, z - 1);
    for (const x of [20, 23, 26]) put('cake', x, 0, z);
    for (const x of [21, 25]) put('lantern', x, 0, z);
  }
  for (const [x, z] of [[18, 16], [28, 16], [18, 24], [28, 24]]) { fill('spruce_post', x, -1, z, x, 0, z); put('lantern', x, 1, z); }
  put('jukebox', ...JUKEBOX);

  // ── A command block by the pond, and the stream that runs off the edge ──
  put('stone_bricks', -10, 1, 4); put('command', -10, 2, 4);
  fill('water', -7, 0, 3, -4, 0, 5);
  fill('water', -6, 0, 6, -5, 0, 10);
  for (const [x, end] of [[-6, -9], [-5, -11]]) fill('water', x, end, 11, x, 0, 11);
  // And one from the airfield, down into the gap.
  fill('water', 19, 7, -10, 21, 7, -10);
  for (const [x, end] of [[19, -7], [20, -12], [21, -5]]) fill('water', x, end, -9, x, 7, -9);

  // ── GovTech: a portal, a checkpoint, and a pen for each kind ──
  fill('path', 13, 0, 4, 27, 0, 5);
  fill('obsidian', 12, 0, 3, 12, 4, 6);
  fill('portal', 12, 1, 4, 12, 3, 5);
  fill('smooth_stone', 15, 1, 6, 15, 4, 6);
  fill('smooth_stone', 15, 1, 3, 15, 4, 3);
  fill('iron', 15, 4, 4, 15, 4, 5);
  put('lamp_off', 15, 5, 3); put('lamp_off', 15, 5, 6);
  put('observer', 15, 5, 4); put('observer', 15, 5, 5);
  for (let x = 16; x <= 27; x++) {
    put('fence_x', x, 1, -2);
    put(PENS.some((p) => p.gate === x) ? 'gate_shut' : 'fence_x', x, 1, GATE_Z);
  }
  for (const x of [15, 19, 23, 27]) for (let z = -2; z < GATE_Z; z++) put('fence_z', x, 1, z);
  for (const cell of SLIME) put('slime', ...cell);

  // ── Minecraft agent: the wheat field and a crafting table ──
  for (const x of FIELD.x) {
    for (const z of FIELD.z) { put('farmland', x, -2, z); put('wheat_7', x, -1, z); }
    put('water', x, -2, 19);
  }
  fill('path', 0, -2, 16, 1, -2, 22);
  put('crafting_table', ...BENCH);
  for (const cell of BALES) put('hay', ...cell);

  // ── The bridge to Bifrost: an oak deck on spruce beams, half a step up at a time ──
  for (let i = 0; i <= 8; i++) {
    const z = -7 - i, top = 1 + i / 2, beam = Math.ceil(top) - 1;
    for (const x of [-14, -13]) put(i % 2 ? 'oak_slab' : 'planks', x, Math.ceil(top) - 1, z);
    for (const x of [-15, -12]) {
      put('spruce', x, beam, z);
      put('spruce_rail_z', x, beam + 1, z);
      if (i % 4 === 0) { put('spruce_post', x, beam + 2, z); put('lantern', x, beam + 3, z); }
      if (i === 2 || i === 6) fill('spruce_log', x, beam - 4, z, x, beam - 1, z);
    }
    if (i === 2 || i === 6) fill('spruce', -14, beam - 2, z, -13, beam - 2, z);
  }
  fill('path', -14, 0, -6, -13, 0, -2);
  fill('path', -14, SET.y, -18, -13, SET.y, -16);

  // ── Bifrost: a film set, the observer that shoots it, and a wall for the pictures ──
  for (let i = 0; i < SET.wide; i++) for (let k = 0; k < SET.wide; k++) for (let j = 0; j < SET.tall; j++) {
    put(scenery(0, i, j, k), SET.x + i, SET.y + j, SET.z + k);
  }
  fill('path', -15, SET.y, -22, -8, SET.y, -19);
  put('spruce_post', LENS[0], LENS[1] - 1, LENS[2]); put('camera', ...LENS); put('lamp_off', LENS[0], LENS[1] + 1, LENS[2]);
  fill('spruce', -13, 5, -24, -9, 9, -24);
  for (const x of [-14, -8]) { fill('spruce_log', x, 5, -24, x, 10, -24); put('lantern', x, 11, -24); }
  fill('spruce_slab', -13, 10, -24, -9, 10, -24);

  // ── Steps up to the airfield ──
  for (let i = 0; i < 7; i++) fill('stone_bricks', 8, i < 3 ? 1 : i - 1, -4 - i, 9, 1 + i, -4 - i);

  // ── The railway, with a trestle wherever there is no ground to carry it ──
  const line = railway();
  line.forEach(([x, y, z], i) => {
    const under = g.get(x, y - 1, z);
    if (under === AIR || under === id('water')) {
      put('spruce', x, y - 1, z);
      if (under === AIR && i % 4 === 0) fill('spruce_log', x, y - 4, z, x, y - 2, z);
    }
    for (let dy = 0; dy < 3; dy++) if (g.get(x, y + dy, z) !== AIR) put('air', x, y + dy, z);
    put('rail', x, y, z);
  });
  // A footpath beside each bridge, for anyone who would rather walk.
  for (let x = 9; x <= 12; x++) if (g.get(x, 0, 9) === AIR) put('spruce', x, 0, 9);
  for (const [y, z] of [[0, 10], [0, 11], [-1, 12], [-2, 13]]) if (g.get(-9, y, z) === AIR) put('spruce', -9, y, z);

  // ── Trees and undergrowth ──
  const tree = (x: number, y: number, z: number, h: number) => {
    const top = y + h;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -2; dy <= 1; dy++) {
      const reach = Math.max(Math.abs(dx), Math.abs(dz)), corner = Math.abs(dx) === reach && Math.abs(dz) === reach && reach > 0;
      if (dy >= 0 ? reach > 1 || (dy === 1 && corner) : corner && reach === 2 && noise(x + dx, z + dz, dy) < 0.7) continue;
      if (g.get(x + dx, top + dy, z + dz) === AIR) put('leaves', x + dx, top + dy, z + dz);
    }
    fill('log', x, y, z, x, top - 1, z);
  };
  tree(-12, 1, 6, 5); tree(27, 8, -20, 5); tree(1, 8, -21, 4);

  const clear = [
    [-13, -10, 9, -1], // the villagers' round
    [-10, 13, 9, 23], // field and yard
    [12, -2, 30, 6], // sorting yard
    [0, -16, 26, -10], // runway
    [13, 16, 29, 25], // dinner
    [-24, -25, -8, -16], // film set
  ];
  const flowers = ['poppy', 'dandelion', 'cornflower', 'oxeye_daisy', 'azure_bluet'];
  for (let x = MIN[0]; x < MIN[0] + SIZE[0]; x++) {
    for (let z = MIN[2]; z < MIN[2] + SIZE[2]; z++) {
      for (const y of [7, 4, 0, -2]) {
        if (g.get(x, y, z) !== id('grass') || g.get(x, y + 1, z) !== AIR) continue;
        const n = noise(x, z, 99);
        const trodden = clear.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
        if (n < (trodden ? 0.04 : 0.17)) put('tall_grass', x, y + 1, z);
        else if (!trodden && n < 0.25) put(flowers[Math.floor(noise(z, x, 5) * flowers.length)], x, y + 1, z);
      }
    }
  }
  return g;
}
