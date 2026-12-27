import type { Tile } from './blocks';
import type { ModelName, Pose } from './entities';
import type { Vec3 } from './mat4';

export interface Particle {
  p: Vec3; v: Vec3;
  life: number;
  size: number;
  gravity: number;
  /** One tile, or several to play through as the particle ages. */
  tiles: number[];
  /** Corner and width of the part of the tile that shows, 0 to 1. */
  u: number; w: number; span: number;
  age: number;
}

/** A line of writing in the world, in one of the game's text colours. */
export interface Line { text: string; tone?: 'white' | 'yellow' | 'green' | 'red' | 'grey' }
export interface Tally { name: string; count: string; done?: boolean }

/**
 * What an act can put in front of the visitor. Everything except blocks and
 * particles lasts one frame, so an act simply says what is there right now.
 */
export interface Stage {
  mob(name: ModelName, pose: Pose): void;
  /** A loose block, such as a display entity or something carried. */
  block(tile: Tile, x: number, y: number, z: number, size?: number, yaw?: number, glow?: boolean): void;
  /** A flat picture that always faces the camera. */
  sprite(tile: Tile, x: number, y: number, z: number, size: number): void;
  /** A hitbox, as F3+B draws them. A weight of 0 is thin and faint, 1 is bold. */
  box(low: Vec3, high: Vec3, color: [number, number, number], weight?: number): void;
  emit(tiles: Tile[], p: Vec3, v: Vec3, life: number, size: number, gravity?: number): void;
  /** Swaps a block, if it is one of those expected there. */
  swap(cell: Vec3, from: string[], to: string): void;
  /** Develops a picture of what is in front of `eye` into one of the frames. */
  snap(frame: number, eye: Vec3, target: Vec3, sky: [number, number, number]): void;
  /** Shows the picture last taken for that frame, facing +z. */
  picture(frame: number, at: Vec3, size: number): void;
  /** Crumbs of a block, as when it breaks or lands. */
  crumbs(cell: Vec3, block: string, count: number): void;

  // Writing. Only shown while the visitor is at this act. A roomy screen gets the
  // first three; a phone gets the note alone, once the camera has arrived.
  tag(line: Line, at: Vec3): void;
  caption(lines: Line[], at: Vec3): void;
  tally(title: string, rows: Tally[]): void;
  note(line: Line, at: Vec3): void;
  /** Who to keep an eye on. A phone's camera, being so close, leans their way. */
  watch(at: Vec3): void;
}

export interface Act {
  slug: string;
  /** Where in the act to begin, in seconds. */
  start: number;
  /** A moment that explains itself as a still, for visitors who prefer no motion. */
  still: number;
  /** Moments to play through first, so that a still has its history on show. */
  rehearse?: number[];
  /** Begin again when the visitor arrives, for acts with a beginning and an end. */
  restarts?: boolean;
  /** Where to begin again, given how far it had gone. Otherwise at the start. */
  again?: (t: number) => number;
  /** Draws the act at time `t`; `dt` has passed since the last frame, or 0 for a still. */
  play(stage: Stage, t: number, dt: number, watched: boolean): void;
}

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const mod = (a: number, n: number) => ((a % n) + n) % n;
/** True on the one frame in which `t` passes `at`. */
export const passes = (t: number, dt: number, at: number) => dt > 0 && t >= at && t - dt < at;
export const typed = (text: string, t: number, perSecond = 26) => text.slice(0, Math.max(0, Math.floor(t * perSecond)));
/** Even drizzle: how many to emit this frame at a given rate. */
export const drizzle = (rate: number, dt: number) => { const n = rate * dt; return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); };
export const jitter = (r: number) => (Math.random() - 0.5) * 2 * r;

/** Position and heading after walking `far` blocks along a line of points. */
export function along(points: readonly (readonly [number, number])[], far: number): { x: number; z: number; yaw: number; done: boolean } {
  let left = Math.max(0, far), yaw = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const d = Math.hypot(bx - ax, bz - az);
    if (d < 1e-6) continue;
    const to = Math.atan2(bx - ax, bz - az);
    // Turn into each new leg over the first half block.
    if (i === 0) yaw = to;
    else yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * clamp(left / 0.5);
    if (left <= d) return { x: mix(ax, bx, left / d), z: mix(az, bz, left / d), yaw, done: false };
    left -= d;
  }
  const [x, z] = points[points.length - 1];
  return { x, z, yaw, done: true };
}
export const lengthOf = (points: readonly (readonly [number, number])[]) =>
  points.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - points[i][0], z - points[i][1]), 0);
