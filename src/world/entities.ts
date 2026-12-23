import { ENTITY_ROWS } from './blocks';
import { SUNLIGHT } from './light';
import { FACES } from './mesh';
import type { Mat4 } from './mat4';

// Box models in Minecraft's own units and UV layout: 16 units to a block, and
// each box unfolds from (u, v) as [right][front][left][back] under [top][bottom].
interface Part {
  size: [w: number, h: number, d: number];
  uv: [number, number];
  /** Centre of the box. */
  at: [number, number, number];
  rotX?: number;
  rotY?: number;
  /** Turns about this point rather than the centre. */
  pivot?: [number, number, number];
  /** Legs: swing direction, pivoting at the hip. */
  swing?: 1 | -1;
  /** The arm that works: chops, waves, throws. */
  hand?: boolean;
  /** What this is on a person, for sneaking. Legs have none: they stay where they are. */
  joint?: 'head' | 'torso' | 'arm';
  /** Elytra: which way this wing opens. */
  wing?: 1 | -1;
  /** Half of a book, hinged on its spine. */
  cover?: 1 | -1;
  /** Clothes and wool sit this far outside the box they wrap. */
  grow?: number;
  mirror?: boolean;
  /** Sheet row, where it differs from the model's. */
  row?: number;
}

interface Skin { hair: string; skin: string; shirt: string; trousers: string; eyes?: string }
// Kenneth has black hair and the grey long-sleeve from the ice rink photo.
const SKINS = {
  kenneth: { hair: '#1d1715', skin: '#d8a27e', shirt: '#55595b', trousers: '#2c3444' },
  agent: { hair: '#5d686f', skin: '#98a5ab', shirt: '#1fa39b', trousers: '#3d4296', eyes: '#7dff6a' },
  ana: { hair: '#4a2c1d', skin: '#b97f5b', shirt: '#c65b3f', trousers: '#33415e' },
  bo: { hair: '#17130f', skin: '#8a5a3c', shirt: '#e0b13c', trousers: '#3b3b40' },
  parrot: { hair: '#b3241c', skin: '#d8a27e', shirt: '#d3352b', trousers: '#8f1f18' },
  bee: { hair: '#2b2118', skin: '#c58d66', shirt: '#f0b92e', trousers: '#33291c' },
  phantom: { hair: '#39497f', skin: '#d9ac8b', shirt: '#4a62ad', trousers: '#2b3763' },
  mei: { hair: '#15110f', skin: '#e3b48f', shirt: '#3f7f6b', trousers: '#262c3a' },
  ravi: { hair: '#120e0c', skin: '#7a4f34', shirt: '#e8e4da', trousers: '#40506e' },
  jo: { hair: '#7b4a22', skin: '#d8a27e', shirt: '#7a5cb0', trousers: '#2d2f38' },
} satisfies Record<string, Skin>;
type SkinName = keyof typeof SKINS;
const FIRST_SKIN = Math.max(...Object.values(ENTITY_ROWS)) + 1;
const SHEET_ROWS = FIRST_SKIN + Object.keys(SKINS).length;
const SHEET = 64;
/** Most mobs fill half of this; the iron golem uses it all, two rows deep. */
const WIDTH = 128;
/** The game draws people a little under their modelled 32 pixels, and everything else as it comes. */
const PERSON = 0.9375;
const H = Math.PI / 2;

const legs = (x: number, z: number, h: number, extra: Partial<Part> = {}): Part[] =>
  ([[x, z, 1], [-x, z, -1], [x, -z, -1], [-x, -z, 1]] as const).map(([px, pz, swing]) => ({
    size: [4, h, 4], uv: [0, 16], at: [px, h / 2, pz], swing, ...extra,
  }));

const standing = (): Part[] => [
  { size: [8, 8, 8], uv: [0, 0], at: [0, 28, 0], joint: 'head' },
  { size: [8, 12, 4], uv: [16, 16], at: [0, 18, 0], joint: 'torso' },
  { size: [4, 12, 4], uv: [40, 16], at: [6, 18, 0], swing: -1, hand: true, joint: 'arm' },
  { size: [4, 12, 4], uv: [40, 16], at: [-6, 18, 0], swing: 1, joint: 'arm' },
  { size: [4, 12, 4], uv: [0, 16], at: [2, 6, 0], swing: 1 },
  { size: [4, 12, 4], uv: [0, 16], at: [-2, 6, 0], swing: -1 },
];
/** Arms out in front, for carrying something. */
const carrying = (): Part[] => standing().map((p, i) => (i === 2 || i === 3 ? { ...p, at: [p.at[0], 21, 5], rotX: -H, swing: undefined, hand: false } : p));
const sitting = (): Part[] => [
  { size: [8, 8, 8], uv: [0, 0], at: [0, 18, 0] },
  { size: [8, 12, 4], uv: [16, 16], at: [0, 8, 0] },
  { size: [4, 12, 4], uv: [40, 16], at: [6, 8.5, 1.5], rotX: -0.5 },
  { size: [4, 12, 4], uv: [40, 16], at: [-6, 8.5, 1.5], rotX: -0.5 },
];
/** On a bench, legs out in front. */
const seated = (): Part[] => [
  ...sitting().map((p, i) => (i === 2 ? { ...p, hand: true } : p)),
  { size: [4, 12, 4], uv: [0, 16], at: [2, 1, 6], rotX: -H },
  { size: [4, 12, 4], uv: [0, 16], at: [-2, 1, 6], rotX: -H },
];
const skinRow = (name: SkinName) => FIRST_SKIN + Object.keys(SKINS).indexOf(name);
const person = (name: SkinName, parts: Part[]) => ({ row: skinRow(name), size: PERSON, parts });
const pilot = (name: SkinName) => ({ row: skinRow(name), size: PERSON, parts: [
  ...standing(),
  { size: [10, 20, 2], uv: [22, 0], at: [0, 14, -3], pivot: [5, 24, -2], wing: 1, grow: 0.1, row: ENTITY_ROWS.elytra },
  { size: [10, 20, 2], uv: [22, 0], at: [0, 14, -3], pivot: [-5, 24, -2], wing: -1, grow: 0.1, mirror: true, row: ENTITY_ROWS.elytra },
] as Part[] });
const villager = (row: number) => ({ row, size: PERSON, parts: [
  { size: [8, 10, 8], uv: [0, 0], at: [0, 29, 0] },
  { size: [2, 4, 2], uv: [24, 0], at: [0, 25, 5] },
  { size: [8, 10, 8], uv: [32, 0], at: [0, 29, 0], grow: 0.51 },
  { size: [16, 16, 1], uv: [30, 47], at: [0, 29.5, 0], rotX: -H },
  { size: [8, 12, 6], uv: [16, 20], at: [0, 18, 0] },
  { size: [8, 20, 6], uv: [0, 38], at: [0, 14, 0], grow: 0.5 },
  { size: [4, 8, 4], uv: [44, 22], at: [6, 19, 1], pivot: [6, 21, 1], rotX: -0.75 },
  { size: [4, 8, 4], uv: [44, 22], at: [-6, 19, 1], pivot: [-6, 21, 1], rotX: -0.75, mirror: true },
  { size: [8, 4, 4], uv: [40, 38], at: [0, 17, 1], pivot: [0, 21, 1], rotX: -0.75 },
  { size: [4, 12, 4], uv: [0, 22], at: [2, 6, 0], swing: 1 },
  { size: [4, 12, 4], uv: [0, 22], at: [-2, 6, 0], swing: -1, mirror: true },
] as Part[] });

interface Model { row: number; parts: Part[]; size?: number }
const MODELS = {
  cow: { row: ENTITY_ROWS.cow, parts: [
    { size: [12, 18, 10], uv: [18, 4], at: [0, 17, -1], rotX: H },
    { size: [8, 8, 6], uv: [0, 0], at: [0, 20, 11] },
    { size: [1, 3, 1], uv: [22, 0], at: [4.5, 24, 11] },
    { size: [1, 3, 1], uv: [22, 0], at: [-4.5, 24, 11] },
    ...legs(4, 6, 12),
  ] as Part[] },
  pig: { row: ENTITY_ROWS.pig, parts: [
    { size: [10, 16, 8], uv: [28, 8], at: [0, 10, 0], rotX: H },
    { size: [8, 8, 8], uv: [0, 0], at: [0, 12, 10] },
    { size: [4, 3, 1], uv: [16, 16], at: [0, 10.5, 14.5] },
    ...legs(3, 5, 6),
  ] as Part[] },
  sheep: { row: ENTITY_ROWS.sheep, parts: [
    { size: [8, 16, 6], uv: [28, 8], at: [0, 15, 0], rotX: H },
    { size: [6, 6, 8], uv: [0, 0], at: [0, 19, 10] },
    ...legs(3, 6, 12),
    { size: [8, 16, 6], uv: [28, 8], at: [0, 15, 0], rotX: H, grow: 1.75, row: ENTITY_ROWS.sheep_fur },
    { size: [6, 6, 6], uv: [0, 0], at: [0, 19, 9], grow: 0.6, row: ENTITY_ROWS.sheep_fur },
    ...legs(3, 6, 6, { grow: 0.5, row: ENTITY_ROWS.sheep_fur }).map((p) => ({ ...p, at: [p.at[0], 9, p.at[2]] })),
  ] as Part[] },
  chicken: { row: ENTITY_ROWS.chicken, parts: [
    { size: [4, 6, 3], uv: [0, 0], at: [0, 12, 4.5], joint: 'head' },
    { size: [4, 2, 2], uv: [14, 0], at: [0, 12, 7], joint: 'head' },
    { size: [2, 2, 2], uv: [14, 4], at: [0, 10, 6], joint: 'head' },
    { size: [6, 8, 6], uv: [0, 9], at: [0, 8, 0], rotX: H },
    { size: [3, 5, 3], uv: [26, 0], at: [1.5, 2.5, 1], swing: 1 },
    { size: [3, 5, 3], uv: [26, 0], at: [-1.5, 2.5, 1], swing: -1 },
    { size: [1, 4, 6], uv: [24, 13], at: [3.5, 9, 0] },
    { size: [1, 4, 6], uv: [24, 13], at: [-3.5, 9, 0] },
  ] as Part[] },
  creeper: { row: ENTITY_ROWS.creeper, parts: [
    { size: [8, 8, 8], uv: [0, 0], at: [0, 22, 0] },
    { size: [8, 12, 4], uv: [16, 16], at: [0, 12, 0] },
    ...legs(2, 4, 6),
  ] as Part[] },
  iron_golem: { row: ENTITY_ROWS.iron_golem, parts: [
    { size: [8, 10, 8], uv: [0, 0], at: [0, 38, 3.5] },
    { size: [2, 4, 2], uv: [24, 0], at: [0, 34, 8.5] },
    { size: [18, 12, 11], uv: [0, 40], at: [0, 27, 0.5] },
    { size: [9, 5, 6], uv: [0, 70], at: [0, 18.5, 0], grow: 0.5 },
    { size: [4, 30, 6], uv: [60, 21], at: [11, 18.5, 0], swing: -1, hand: true },
    { size: [4, 30, 6], uv: [60, 58], at: [-11, 18.5, 0], swing: 1 },
    { size: [6, 16, 5], uv: [37, 0], at: [4.5, 8, 0.5], swing: 1 },
    { size: [6, 16, 5], uv: [60, 0], at: [-4.5, 8, 0.5], swing: -1, mirror: true },
  ] as Part[] },
  minecart: { row: ENTITY_ROWS.minecart, parts: [
    { size: [20, 16, 2], uv: [0, 10], at: [0, 1, 0], rotX: -H },
    { size: [16, 8, 2], uv: [0, 0], at: [0, 6, 7] },
    { size: [16, 8, 2], uv: [0, 0], at: [0, 6, -7], rotY: Math.PI },
    { size: [16, 8, 2], uv: [0, 0], at: [9, 6, 0], rotY: H },
    { size: [16, 8, 2], uv: [0, 0], at: [-9, 6, 0], rotY: -H },
  ] as Part[] },
  // Lying open on its spine; `wings` spreads the covers.
  book: { row: ENTITY_ROWS.book, parts: [
    { size: [6, 10, 0.2], uv: [0, 0], at: [3, 24, 0.1], pivot: [0, 24, 0], cover: 1 },
    { size: [6, 10, 0.2], uv: [16, 0], at: [-3, 24, 0.1], pivot: [0, 24, 0], cover: -1 },
    { size: [5, 8, 1], uv: [0, 10], at: [2.6, 24, 0.8], pivot: [0, 24, 0], cover: 1 },
    { size: [5, 8, 1], uv: [12, 10], at: [-2.6, 24, 0.8], pivot: [0, 24, 0], cover: -1 },
  ] as Part[] },
  villager_none: villager(ENTITY_ROWS.villager_none),
  villager_farmer: villager(ENTITY_ROWS.villager_farmer),
  villager_librarian: villager(ENTITY_ROWS.villager_librarian),
  villager_armorer: villager(ENTITY_ROWS.villager_armorer),
  villager_cartographer: villager(ENTITY_ROWS.villager_cartographer),
  agent: person('agent', standing()),
  agent_carrying: person('agent', carrying()),
  ana: person('ana', standing()),
  bo: person('bo', standing()),
  mei: person('mei', standing()),
  ravi: person('ravi', standing()),
  jo: person('jo', standing()),
  ana_seated: person('ana', seated()),
  bo_seated: person('bo', seated()),
  mei_seated: person('mei', seated()),
  ravi_seated: person('ravi', seated()),
  jo_seated: person('jo', seated()),
  parrot: pilot('parrot'),
  bee: pilot('bee'),
  phantom: pilot('phantom'),
  kenneth: person('kenneth', standing()),
  kenneth_sitting: person('kenneth', sitting()),
};
export type ModelName = keyof typeof MODELS;

export interface Pose {
  x: number; y: number; z: number; yaw: number;
  /** Nose down is positive. Tilts and rolls about the chest. */
  pitch?: number;
  roll?: number;
  /** Walk cycle, in radians. */
  stride?: number;
  /** How far the working arm is raised, in radians. */
  arm?: number;
  /** Holding shift, 0 to 1: bent at the waist over legs that stay put. */
  sneak?: number;
  /** A bird's head going down to the ground, in radians. */
  peck?: number;
  /** How far elytra are open, 0 to 1. */
  wings?: number;
}


const CHEST = 18;
const NECK = 24;
/** The game's own sneaking pose: how far each part drops, and how far the hips sit behind the neck. */
const DROP = { head: 4.2, torso: 3.2, arm: 3.2 }, REACH = 4, BEND = 0.5, ARM_BACK = 0.4;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function paintSkin(ctx: CanvasRenderingContext2D, top: number, { hair, skin, shirt, trousers, eyes }: Skin): void {
  const r = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, top + y, w, h); };
  r(skin, 0, 0, 32, 16);
  r(hair, 8, 0, 8, 8);
  r(hair, 0, 8, 32, 2); r(hair, 24, 8, 8, 6);
  r(hair, 0, 10, 2, 3); r(hair, 6, 10, 1, 1); r(hair, 22, 10, 2, 3);
  r(hair, 8, 10, 3, 1); r(hair, 14, 10, 2, 1);
  const dim = 'rgb(0 0 0 / 0.16)';
  r(eyes ?? '#ffffff', 9, 12, 1, 1); r(eyes ?? '#ffffff', 14, 12, 1, 1);
  r(eyes ?? '#33231c', 10, 12, 1, 1); r(eyes ?? '#33231c', 13, 12, 1, 1);
  r(dim, 11, 13, 2, 1); r(dim, 11, 14, 2, 1);
  r(trousers, 0, 16, 16, 16); r('#1b1c20', 0, 30, 16, 2);
  r(shirt, 16, 16, 24, 16); r(dim, 16, 30, 24, 2);
  r(shirt, 40, 16, 16, 16); r(dim, 40, 20, 4, 8); r(skin, 40, 29, 16, 3); r(skin, 48, 16, 4, 4);
}

// Each box of each mob is one instance of a cube. Its matrix, size and place on
// the sheet are worked out once a frame, and all of them go in a single draw.
const VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 across; layout(location=3) in vec3 mirrored; layout(location=4) in vec3 down;
layout(location=5) in vec4 r0; layout(location=6) in vec4 r1; layout(location=7) in vec4 r2;
layout(location=8) in vec4 size; layout(location=9) in vec3 at;
uniform mat4 vp; centroid out vec2 uv; out float light; out vec3 world; out vec3 normal;
void main(){
  vec4 q = vec4(p * (size.xyz * .5 + size.w), 1.);
  world = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); gl_Position = vp * vec4(world, 1.);
  normal = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n))); vec3 a = normal * normal;
  light = a.x*.88 + a.z*.88 + a.y*(normal.y>0.?1.:.8);
  uv = (at.xy + vec2(dot(at.z > .5 ? mirrored : across, size.xyz), dot(down, size.xyz))) / vec2(${WIDTH}., ${SHEET * SHEET_ROWS}.);
}`;
const FRAG = `#version 300 es
precision highp float; uniform sampler2D tex; centroid in vec2 uv; in float light; in vec3 world; in vec3 normal; out vec4 o;
${SUNLIGHT}
void main(){ vec4 c = texture(tex, uv); if(c.a<.5) discard; o = vec4(lit(c.rgb*light, sunlight(world, normalize(normal))), 1.); }`;
const DEPTH_FRAG = `#version 300 es
precision mediump float; uniform sampler2D tex; centroid in vec2 uv; void main(){ if(texture(tex, uv).a<.5) discard; }`;

/** Rows of the matrix, size and grow, then u, v and whether it is mirrored. */
const PER_BOX = 19;

/** One affine matrix, turned and moved in place so a busy frame makes no garbage. */
class Placer {
  /** Column by column: x axis, y axis, z axis, origin. */
  readonly m = new Float64Array(12);
  private turn(a: number, b: number, t: number): void {
    const { m } = this, c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < 3; i++) {
      const p = m[a + i], q = m[b + i];
      m[a + i] = p * c + q * s;
      m[b + i] = q * c - p * s;
    }
  }
  copy(from: Placer): void { this.m.set(from.m); }
  reset(): void { this.m.fill(0); this.m[0] = this.m[4] = this.m[8] = 1; }
  move(x: number, y: number, z: number): void {
    const { m } = this;
    for (let i = 0; i < 3; i++) m[9 + i] += m[i] * x + m[3 + i] * y + m[6 + i] * z;
  }
  rotX(t: number): void { this.turn(3, 6, t); }
  rotY(t: number): void { this.turn(6, 0, t); }
  rotZ(t: number): void { this.turn(0, 3, t); }
  scale(s: number): void { for (let i = 0; i < 9; i++) this.m[i] *= s; }
}

export type Compile = (vert: string, frag: string) => WebGLProgram;

export class Entities {
  private lit: WebGLProgram;
  private depth: WebGLProgram;
  private uniforms = new Map<WebGLProgram, Record<'tex' | 'vp' | 'sun' | 'shade', WebGLUniformLocation | null>>();
  private vao: WebGLVertexArrayObject;
  private instances: WebGLBuffer;
  private data = new Float32Array(PER_BOX * 1024);
  private count = 0;
  private base = new Placer();
  private part = new Placer();
  private gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext, compile: Compile, sheet: HTMLImageElement) {
    this.gl = gl;
    this.lit = compile(VERT, FRAG);
    this.depth = compile(VERT, DEPTH_FRAG);
    for (const program of [this.lit, this.depth]) {
      const find = (name: string) => gl.getUniformLocation(program, name);
      this.uniforms.set(program, { tex: find('tex'), vp: find('vp'), sun: find('sun'), shade: find('shade') });
    }
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube()), gl.STATIC_DRAW);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 60, i * 12);
    }
    this.instances = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    [4, 4, 4, 4, 3].forEach((size, i) => {
      gl.enableVertexAttribArray(5 + i);
      gl.vertexAttribPointer(5 + i, size, gl.FLOAT, false, PER_BOX * 4, i * 16);
      gl.vertexAttribDivisor(5 + i, 1);
    });

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = SHEET * SHEET_ROWS;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(sheet, 0, 0);
    Object.values(SKINS).forEach((skin, i) => paintSkin(ctx, SHEET * (FIRST_SKIN + i), skin));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Works out where every box of these mobs goes. Drawn as often as needed afterwards. */
  pose(mobs: [ModelName, Pose][], visible: (x: number, y: number, z: number) => boolean): void {
    this.count = 0;
    for (const [name, pose] of mobs) if (visible(pose.x, pose.y + 1, pose.z)) this.add(name, pose);
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * PER_BOX), gl.DYNAMIC_DRAW);
  }

  private add(name: ModelName, { x, y, z, yaw, pitch = 0, roll = 0, stride = 0, arm = 0, sneak = 0, peck = 0, wings = 0 }: Pose): void {
    const { base, part: m } = this;
    const { row, parts, size = 1 } = MODELS[name] as Model;
    base.reset();
    base.move(x, y, z);
    base.rotY(yaw);
    if (pitch || roll) {
      const chest = (CHEST / 16) * size;
      base.move(0, chest, 0);
      base.rotX(pitch);
      base.rotZ(roll);
      base.move(0, -chest, 0);
    }
    base.scale(size / 16);
    for (const part of parts) {
      m.copy(base);
      const [px, py, pz] = part.at;
      if (sneak && part.joint) {
        m.move(0, -DROP[part.joint] * sneak, REACH * sneak);
        if (part.joint === 'torso') { m.move(0, NECK, 0); m.rotX(BEND * sneak); m.move(0, -NECK, 0); }
      }
      if (peck && part.joint === 'head') { m.move(0, 9, 3); m.rotX(peck); m.move(0, -9, -3); }
      if (part.pivot) {
        const [ax, ay, az] = part.pivot;
        m.move(ax, ay, az);
        if (part.wing) { m.rotX(0.26 - 0.1 * wings); m.rotZ(part.wing * (0.12 + 1.3 * wings)); }
        else if (part.cover) m.rotY(-part.cover * mix(1.45, 0.35, wings));
        else m.rotX(part.rotX ?? 0);
        m.move(-ax, -ay, -az);
      }
      const lift = (part.swing ? Math.sin(stride) * 0.55 * part.swing : 0) - (part.hand ? arm : 0) + (part.joint === 'arm' ? ARM_BACK * sneak : 0);
      if (lift) {
        const shoulder = py + part.size[1] / 2 - (part.hand ? 2 : 0);
        m.move(px, shoulder, pz);
        m.rotX(lift);
        m.move(-px, -shoulder, -pz);
      }
      m.move(px, py, pz);
      if (part.rotY) m.rotY(part.rotY);
      if (part.rotX && !part.pivot) m.rotX(part.rotX);

      let i = this.count++ * PER_BOX;
      if (i + PER_BOX > this.data.length) {
        const bigger = new Float32Array(this.data.length * 2);
        bigger.set(this.data);
        this.data = bigger;
      }
      const { data } = this;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[i++] = m.m[c * 3 + r];
      data[i++] = part.size[0]; data[i++] = part.size[1]; data[i++] = part.size[2]; data[i++] = part.grow ?? 0;
      data[i++] = part.uv[0]; data[i++] = part.uv[1] + (part.row ?? row) * SHEET; data[i++] = part.mirror ? 1 : 0;
    }
  }

  /** `shadow` draws into the sun's depth map instead of the screen. */
  draw(viewProjection: Mat4, sun: Mat4, shadow: boolean): void {
    if (!this.count) return;
    const { gl } = this;
    const program = shadow ? this.depth : this.lit, uniforms = this.uniforms.get(program)!;
    gl.useProgram(program);
    gl.bindVertexArray(this.vao);
    gl.uniform1i(uniforms.tex, 1);
    gl.uniformMatrix4fv(uniforms.vp, false, viewProjection);
    if (!shadow) {
      gl.uniform1i(uniforms.shade, 2);
      gl.uniformMatrix4fv(uniforms.sun, false, sun);
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.count);
  }
}

/** Corner, normal, and where on the sheet it falls as multiples of the box's own width, height and depth. */
function cube(): number[] {
  // FACES order: top, bottom, front, back, +x, -x. Each is a left edge, a top edge, a width and a height.
  const W = [1, 0, 0], TALL = [0, 1, 0], D = [0, 0, 1], NONE = [0, 0, 0];
  const add = (...v: number[][]) => [0, 1, 2].map((i) => v.reduce((sum, w) => sum + w[i], 0));
  const rects = [[D, NONE, W, D], [add(D, W), NONE, W, D], [D, D, W, TALL], [add(D, D, W), D, W, TALL], [add(D, W), D, D, TALL], [NONE, D, D, TALL]];
  const out: number[] = [];
  FACES.forEach((f, i) => {
    const [left, top, wide, high] = rects[i];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [
      ...[0, 1, 2].map((k) => f.n[k] + a * f.u[k] + b * f.v[k]), ...f.n,
      ...(a > 0 ? add(left, wide) : left), ...(a > 0 ? left : add(left, wide)), ...(b > 0 ? add(top, high) : top),
    ]);
    for (const k of [0, 1, 2, 0, 2, 3]) out.push(...corners[k]);
  });
  return out;
}
