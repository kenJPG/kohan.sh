import { AIR, BLOCKS, RAIL, WATER, tile, type Box } from './blocks';
import { CHUNK, MIN, SIZE, type Grid } from './grid';

/** x, y, z, u, v, tile row, light */
export const STRIDE = 7;

/** Vertices, written straight into a typed array that grows as needed and is used again. */
export class Sink {
  data = new Float32Array(STRIDE * 6 * 512);
  length = 0;
  vertex(x: number, y: number, z: number, u: number, v: number, row: number, light: number): void {
    if (this.length + STRIDE > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const { data } = this;
    let i = this.length;
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = u; data[i++] = v; data[i++] = row; data[i++] = light;
    this.length = i;
  }
  /** What has been written. Only good until the next `clear`. */
  view(): Float32Array { return this.data.subarray(0, this.length); }
  clear(): this { this.length = 0; return this; }
}
/** A light value just over 1 marks plants, which catch the sun from any side. */
const PLANT_LIGHT = 1.001;

// Each face: outward normal, then its two in-plane axes (u runs right, v down)
// as seen from outside, and a fixed directional shade on top of the sunlight.
interface Face { n: number[]; u: number[]; v: number[]; shade: number; slot: 0 | 1 | 2 }
export const FACES: Face[] = [
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 1, slot: 1 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1], shade: 0.8, slot: 2 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0], shade: 0.88, slot: 0 },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0], shade: 0.86, slot: 0 },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0], shade: 0.94, slot: 0 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0], shade: 0.82, slot: 0 },
];
const AO = [0.52, 0.7, 0.86, 1];

/** Pushes one face of a box (block-local, 0..1) as two triangles. */
export function pushFace(
  out: Sink, f: Face, ox: number, oy: number, oz: number,
  b: Box, row: number, light: number | number[], flip = false,
): void {
  const order = flip ? FLIPPED : QUAD;
  for (let i = 0; i < 6; i++) {
    const at = order[i], right = at === 1 || at === 2, low = at >= 2;
    let u = 0, v = 0;
    for (let a = 0; a < 3; a++) {
      const from = b[a] / 16, to = b[a + 3] / 16;
      if (f.n[a]) P[a] = f.n[a] > 0 ? to : from;
      else if (f.u[a]) { P[a] = (f.u[a] > 0) === right ? to : from; u = f.u[a] > 0 ? P[a] : 1 - P[a]; }
      else { P[a] = (f.v[a] > 0) === low ? to : from; v = f.v[a] > 0 ? P[a] : 1 - P[a]; }
    }
    out.vertex(ox + P[0], oy + P[1], oz + P[2], u, v, row, typeof light === 'number' ? light : light[at]);
  }
}
const P = [0, 0, 0];
const QUAD = [0, 1, 2, 0, 2, 3], FLIPPED = [1, 2, 3, 1, 3, 0];

const FULL: Box = [0, 0, 0, 16, 16, 16];

/** Which way a rail runs, from the rails next to it, and which side climbs. */
function railShape(g: Grid, x: number, y: number, z: number): { row: number; turn: number; climb: [number, number] | null } {
  let climb: [number, number] | null = null;
  const joins = (dx: number, dz: number) => {
    if (g.get(x + dx, y + 1, z + dz) === RAIL) { climb = [dx, dz]; return true; }
    return g.get(x + dx, y, z + dz) === RAIL || g.get(x + dx, y - 1, z + dz) === RAIL;
  };
  const n = joins(0, -1), s = joins(0, 1), w = joins(-1, 0), e = joins(1, 0);
  if (!(n && s) && !(e && w) && (n || s) && (e || w)) {
    // The corner tile as drawn joins south and east.
    return { row: tile('rail_corner'), turn: s && e ? 0 : s && w ? 1 : n && w ? 2 : 3, climb: null };
  }
  return { row: tile('rail'), turn: e || w ? 1 : 0, climb };
}

/** An upright sheet seen from both sides, so back-face culling never hides it. */
const BOTH_SIDES = [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0];

const STILL = new Sink(), MOVING = new Sink();
/**
 * Meshes one column of the world. `moving` holds water and portals, whose tiles
 * are animated. Both are only good until the next call.
 */
export function meshChunk(g: Grid, chunk: number): { still: Float32Array; moving: Float32Array } {
  const out = STILL.clear(), moving = MOVING.clear();
  const across = Math.ceil(SIZE[0] / CHUNK);
  const x0 = MIN[0] + (chunk % across) * CHUNK, z0 = MIN[2] + Math.floor(chunk / across) * CHUNK;
  const x1 = Math.min(x0 + CHUNK, MIN[0] + SIZE[0]), z1 = Math.min(z0 + CHUNK, MIN[2] + SIZE[2]);
  for (let y = MIN[1]; y < MIN[1] + SIZE[1]; y++)
  for (let z = z0; z < z1; z++)
  for (let x = x0; x < x1; x++) {
    const block = g.get(x, y, z);
    if (block === AIR) continue;
    const def = BLOCKS[block]!;

    if (def.shape === 'cross' || def.shape === 'crop') {
      const sheets = def.shape === 'cross'
        ? [[0.15, 0.15, 0.85, 0.85], [0.15, 0.85, 0.85, 0.15]]
        : [[0, 0.25, 1, 0.25], [0, 0.75, 1, 0.75], [0.25, 0, 0.25, 1], [0.75, 0, 0.75, 1]];
      // Crops stand on farmland, which is a pixel lower than other blocks.
      const base = def.shape === 'crop' ? y - 1 / 16 : y;
      for (const [ax, az, bx, bz] of sheets) {
        const q = [[ax, 1, az, 0, 0], [bx, 1, bz, 1, 0], [bx, 0, bz, 1, 1], [ax, 0, az, 0, 1]];
        for (const i of BOTH_SIDES) out.vertex(x + q[i][0], base + q[i][1], z + q[i][2], q[i][3], q[i][4], def.tiles[0], PLANT_LIGHT);
      }
      continue;
    }

    if (def.shape === 'flat') {
      const { row, turn, climb } = railShape(g, x, y, z);
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (const i of QUAD) {
        const [px, pz] = uv[i], [u, v] = uv[(i + 4 - turn) % 4];
        const up = climb && (climb[0] ? (climb[0] > 0 ? px : 1 - px) : climb[1] > 0 ? pz : 1 - pz);
        out.vertex(x + px, y + 0.06 + (up || 0), z + pz, u, v, row, 1);
      }
      continue;
    }

    if (def.shape === 'portal') {
      const q = [[0.5, 1, 1, 0, 0], [0.5, 1, 0, 1, 0], [0.5, 0, 0, 1, 1], [0.5, 0, 1, 0, 1]];
      for (const i of BOTH_SIDES) moving.vertex(x + q[i][0], y + q[i][1], z + q[i][2], q[i][3], q[i][4], def.tiles[0], 1.2);
      continue;
    }

    if (def.shape === 'water') {
      const covered = g.get(x, y + 1, z) === WATER;
      const box: Box = [0, 0, 0, 16, covered ? 16 : 14, 16];
      for (const f of FACES) {
        const next = g.get(x + f.n[0], y + f.n[1], z + f.n[2]);
        if (next === WATER || (f.n[1] !== 1 && g.opaque(x + f.n[0], y + f.n[1], z + f.n[2]))) continue;
        pushFace(moving, f, x, y, z, box, def.tiles[f.slot], 0.9 + f.shade * 0.25);
      }
      continue;
    }

    for (const f of FACES) {
      const row = (f.n[2] === 1 ? def.front : f.n[2] === -1 ? def.back : undefined) ?? def.tiles[f.slot];
      if (def.shape === 'boxes') {
        for (const b of def.boxes!) pushFace(out, f, x, y, z, b, row, f.shade);
        continue;
      }
      const [nx, ny, nz] = f.n;
      const next = g.get(x + nx, y + ny, z + nz);
      // Same-type neighbours hide each other too, so glass panes read as one sheet.
      if (g.opaque(x + nx, y + ny, z + nz) || (next === block && def.name === 'glass')) continue;

      // Corner darkening from the three cells that touch each vertex.
      const occ = (a: number, b: number) =>
        g.opaque(x + nx + a * f.u[0] + b * f.v[0], y + ny + a * f.u[1] + b * f.v[1], z + nz + a * f.u[2] + b * f.v[2]) ? 1 : 0;
      const ao = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
        const s1 = occ(a, 0), s2 = occ(0, b);
        return AO[s1 && s2 ? 0 : 3 - s1 - s2 - occ(a, b)] * f.shade;
      });
      pushFace(out, f, x, y, z, FULL, row, ao, ao[0] + ao[2] < ao[1] + ao[3]);
    }
  }
  return { still: out.view(), moving: moving.view() };
}
