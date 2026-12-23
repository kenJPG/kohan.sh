import { BLOCKS, type BlockDef, type Box, type Part } from './blocks';
import type { Grid } from './grid';

// What a block looks like and what it feels like to walk into, once its
// neighbours are known. Drawing and walking both ask here, so they agree.

const POST: Part = { box: [6, 0, 6, 10, 16, 10] };
const SIDES = [
  { dx: 0, dz: -1, full: 'n', bars: [[7, 6, 0, 9, 9, 7], [7, 12, 0, 9, 15, 7]] },
  { dx: 0, dz: 1, full: 's', bars: [[7, 6, 9, 9, 9, 16], [7, 12, 9, 9, 15, 16]] },
  { dx: -1, dz: 0, full: 'w', bars: [[0, 6, 7, 7, 9, 9], [0, 12, 7, 7, 15, 9]] },
  { dx: 1, dz: 0, full: 'e', bars: [[9, 6, 7, 16, 9, 9], [9, 12, 7, 16, 15, 9]] },
] as const;
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' } as const;
/** Every combination of joins, made once: bit i is SIDES[i]. */
const FENCES = Array.from({ length: 16 }, (_, joins): Part[] =>
  [POST, ...SIDES.flatMap(({ bars }, i) => (joins & (1 << i) ? bars.map((box) => ({ box: [...box] as Box })) : []))]);
const FENCE_HITS = Array.from({ length: 16 }, (_, joins): Box[] =>
  [[6, 0, 6, 10, 24, 10], ...SIDES.flatMap(({ bars: [bar] }, i): Box[] => (joins & (1 << i) ? [[bar[0], 0, bar[2], bar[3], 24, bar[5]]] : []))]);

/** A fence reaches for other fences, for the ends of gates, and for anything with a whole side to meet. */
function meets(def: BlockDef | null, { dx, full }: (typeof SIDES)[number]): boolean {
  if (!def) return false;
  if (def.shape === 'fence') return true;
  if (def.name.includes('gate_')) return def.name.startsWith('spruce') ? !dx : !!dx;
  // The tall back of a stair, if it is turned this way.
  return def.name.includes('_stairs_') ? def.name.split('_stairs_')[1][0] === OPPOSITE[full] : def.opaque;
}
const joinsAt = (g: Grid, x: number, y: number, z: number) =>
  SIDES.reduce((bits, side, i) => (meets(BLOCKS[g.get(x + side.dx, y, z + side.dz)], side) ? bits | (1 << i) : bits), 0);

/** The boxes that make up a block, or undefined for a plain cube and anything flat. */
export function partsAt(g: Grid, x: number, y: number, z: number): Part[] | undefined {
  const def = BLOCKS[g.get(x, y, z)];
  return def?.shape === 'fence' ? FENCES[joinsAt(g, x, y, z)] : def?.parts;
}

const WHOLE: Box[] = [[0, 0, 0, 16, 16, 16]], NOTHING: Box[] = [];
const SHAPES = new Map<BlockDef, Box[]>();
/** What a walker bumps into there, in sixteenths. Fences are taller than they look. */
export function solidsAt(g: Grid, x: number, y: number, z: number): Box[] {
  const def = BLOCKS[g.get(x, y, z)];
  if (!def?.solid) return NOTHING;
  if (def.shape === 'fence') return FENCE_HITS[joinsAt(g, x, y, z)];
  let hit = SHAPES.get(def);
  if (!hit) { hit = def.hit ?? def.parts?.map((p) => p.box) ?? WHOLE; SHAPES.set(def, hit); }
  return hit;
}
