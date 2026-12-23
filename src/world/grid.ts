import { AIR, BLOCKS } from './blocks';

// World bounds, inclusive minimums. y = 0 is the grass of the main island.
export const MIN = [-26, -14, -29] as const;
export const SIZE = [60, 40, 60] as const;
/** The world is meshed in square columns this wide, so a change only rebuilds its own. */
export const CHUNK = 12;
const ACROSS = Math.ceil(SIZE[0] / CHUNK);
export const CHUNKS = ACROSS * Math.ceil(SIZE[2] / CHUNK);

export class Grid {
  readonly cells = new Uint8Array(SIZE[0] * SIZE[1] * SIZE[2]);
  /** Columns that need meshing again. */
  readonly dirty = new Set<number>(Array.from({ length: CHUNKS }, (_, i) => i));

  private index(x: number, y: number, z: number): number {
    const i = x - MIN[0], j = y - MIN[1], k = z - MIN[2];
    if (i < 0 || j < 0 || k < 0 || i >= SIZE[0] || j >= SIZE[1] || k >= SIZE[2]) return -1;
    return (j * SIZE[2] + k) * SIZE[0] + i;
  }
  get(x: number, y: number, z: number): number {
    const i = this.index(x, y, z);
    return i < 0 ? AIR : this.cells[i];
  }
  /** Returns false when the position is outside the world. */
  set(x: number, y: number, z: number, block: number): boolean {
    const i = this.index(x, y, z);
    if (i < 0) return false;
    this.cells[i] = block;
    // Faces and corner shading reach one block into the next column.
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      if (this.index(x + dx, y, z + dz) < 0) continue;
      this.dirty.add(Math.floor((z + dz - MIN[2]) / CHUNK) * ACROSS + Math.floor((x + dx - MIN[0]) / CHUNK));
    }
    return true;
  }
  each(visit: (x: number, y: number, z: number, block: number) => void): void {
    this.cells.forEach((block, i) => {
      if (block) visit(MIN[0] + (i % SIZE[0]), MIN[1] + Math.floor(i / (SIZE[0] * SIZE[2])), MIN[2] + (Math.floor(i / SIZE[0]) % SIZE[2]), block);
    });
  }
  opaque(x: number, y: number, z: number): boolean {
    return BLOCKS[this.get(x, y, z)]?.opaque ?? false;
  }
}

/** Small deterministic hash, so every visitor gets the same island. */
export function noise(x: number, y: number, z = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
