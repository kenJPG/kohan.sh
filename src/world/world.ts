import { airfield } from './acts/airfield';
import { dinner } from './acts/dinner';
import { farm } from './acts/farm';
import { filmset } from './acts/filmset';
import { library } from './acts/library';
import { yard } from './acts/yard';
import { BLOCKS, MOBS_URL, RAIL, TILE_COUNT, TILES_URL, id, tile, type Box, type Tile } from './blocks';
import { Entities, type ModelName, type Pose } from './entities';
import { CHUNK, CHUNKS, MIN, SIZE, type Grid } from './grid';
import { FRAMES, LANDMARKS, buildIsland, railway, type Shot } from './island';
import { SHADOW_SIZE, SUNLIGHT, sunMatrix } from './light';
import { PIECES } from './pieces';
import { FACES, STRIDE, Sink, meshChunk, pushFace } from './mesh';
import { solidsAt } from './shape';
import { mix, type Act, type Line, type Particle, type Stage, type Tally } from './stage';
import { multiply, perspective, rotateY, scale, transform, translation, view, type Mat4, type Vec3 } from './mat4';

const VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec2 t; layout(location=2) in float row; layout(location=3) in float light;
uniform mat4 vp, model; uniform float frame; centroid out vec3 uv; out float l; out vec3 world;
void main(){ vec4 q = model * vec4(p,1.); world = q.xyz; gl_Position = vp * q; uv = vec3(t,row+frame); l = light; }`;
const FRAG = `#version 300 es
precision highp float; precision mediump sampler2DArray;
uniform sampler2DArray tex; uniform float alpha; uniform bool plain;
centroid in vec3 uv; in float l; in vec3 world; out vec4 o;
${SUNLIGHT}
void main(){
  vec4 c = texture(tex, uv); if(c.a<.4) discard;
  vec3 rgb = c.rgb * l;
  if (!plain) {
    vec3 n = l > 1.0005 ? SUN : normalize(cross(dFdx(world), dFdy(world)));
    rgb = lit(rgb, sunlight(world, n));
  }
  // Falling water thins out on its way into the void.
  float a = !plain && alpha < 1. ? alpha * smoothstep(-14., -5., world.y) : alpha;
  a *= close(world); o = vec4(min(rgb, 1.) * a, a);
}`;
const DEPTH_FRAG = `#version 300 es
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray tex; centroid in vec3 uv; void main(){ if(texture(tex, uv).a<.4) discard; }`;
const LINE_VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 c; uniform mat4 vp; out vec4 color; void main(){ gl_Position = vp * vec4(p,1.); color = c; }`;
const LINE_FRAG = `#version 300 es
precision mediump float; in vec4 color; out vec4 o; void main(){ o = vec4(color.rgb * color.a, color.a); }`;

// A picture in a frame, with the paper border a map has.
const PRINT_VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec2 t; uniform mat4 vp; out vec2 uv; void main(){ gl_Position = vp * vec4(p,1.); uv = t; }`;
const PRINT_FRAG = `#version 300 es
precision mediump float; uniform sampler2D prints; uniform float dim; uniform float frame; in vec2 uv; out vec4 o;
void main(){ vec2 a = (uv - .5) * 1.1 + .5; bool inside = all(greaterThan(a, vec2(0.))) && all(lessThan(a, vec2(1.)));
  o = inside ? vec4(texture(prints, vec2((frame + clamp(a.x, .005, .995)) / ${FRAMES.length}., a.y)).rgb, 1.) : vec4(.87, .79, .6, 1.); o *= 1. - dim; }`;

type Cell = [number, number, number];

/** What the page wants the camera to do right now. */
export interface Rig {
  shot: Shot;
  /** Centre and size of the clear part of the canvas, as fractions of it. */
  area: { x: number; y: number; w: number; h: number };
  /** Where the book beside the picture stops, in pixels from the left. Captions stay clear of it. */
  bookEnds: number;
  /** How far a drag may turn the view. */
  spin: [min: number, max: number];
  /** The story on screen, if the page has scrolled to one. */
  scene: string | null;
  /** The tour is over and the whole place is in view again. */
  finale: boolean;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  /** Name tags keyed by landmark slug. */
  tags: Map<string, HTMLElement>;
  /** Writing that the acts put into the world. */
  labels: HTMLElement[];
  tally: HTMLElement;
  /** Whether there is room for more than one line of it at a time. */
  roomy: () => boolean;
  caption: HTMLElement;
  reducedMotion: boolean;
  /** Takes the place of a picture of the same view, so the camera starts where it means to stay. */
  takesOver?: boolean;
  rig: () => Rig;
  onWalkChange: (walking: boolean) => void;
  /** The landmark within reach while walking, or null. */
  onNear: (slug: string | null) => void;
  onVisit: (slug: string) => void;
  /** The browser took the graphics context away, as phones do under memory pressure. */
  onLost: () => void;
}

interface Mesh { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number; low?: number; high?: number }
type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Camera { target: Vec3; yaw: number; pitch: number; distance: number; x: number; y: number }

const FOV = 0.5;
/** Seconds for hitboxes to appear, or go. */
const BOX_FADE = 0.18;
/** How much of the way to the action a phone's camera moves. */
const LEAN = 0.4;
const INTRO_SECONDS = 1.6;
const IDENTITY = translation(0, 0, 0);
const CARD = [0, 1, 2, 0, 2, 3];
/** Two triangles for each side of a bar; the bits of a corner say which end of x, y and z it is at. */
const BAR = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].flatMap(([p, q, r, s]) => [p, q, r, p, r, s]);
/** Seconds each water and portal frame is held, and how many there are. */
const FRAME_SECONDS = 0.1, FRAME_COUNT = 16;
/** Pictures are as sharp as an in-game map: 128 pixels a side. */
const PRINT = 128;
/**
 * Pixels per CSS pixel to draw at, and frames between shadow updates. Starts at
 * the best and steps down when a device cannot keep up and drawing less helps.
 */
const QUALITY = [{ ratio: 3, shadows: 1 }, { ratio: 2, shadows: 1 }, { ratio: 1.5, shadows: 2 }, { ratio: 1.25, shadows: 2 }, { ratio: 1, shadows: 3 }];
const SLOW_MS = 24, JUDGED_FRAMES = 45, TRIAL_FRAMES = 18, SETTLING_FRAMES = 3;
/** The most pixels to smooth the edges of. Every phone is under it; big sharp screens can do without. */
const SMOOTHED_PIXELS = 4.5e6;

/** The steps that make a difference on this screen, and never so few pixels that it looks blocky. */
function qualitySteps(): typeof QUALITY {
  const density = window.devicePixelRatio || 1, least = Math.min(1.5, density / 2);
  const drawn = ({ ratio, shadows }: (typeof QUALITY)[number]) => `${Math.min(density, ratio)} ${shadows}`;
  return QUALITY.filter((step, i) => step.ratio >= least && QUALITY.findIndex((other) => drawn(other) === drawn(step)) === i);
}
/** On screens faster than 100 Hz, every other frame is plenty and easier on the battery. */
const LEAST_MS = 9.5;
/** Script time a frame may spend on blocks that changed; the rest wait for the next one. */
const MESHING_MS = 3;
const ACTS: Act[] = [airfield, library, yard, filmset, farm, dinner];
/** The player's own measurements: blocks, blocks a second, and the default field of view. */
const EYE = 1.62, TALL = 1.8, HALF_WIDTH = 0.3, STEP = 0.6;
const WALK = 4.317, SPRINT = 5.612, GRAVITY = 32, JUMP = 8.95, SIGHT = (70 * Math.PI) / 180;
const SPAWN: Vec3 = [-1.5, 1, 6.8];
/** How far everything away from the scene being read fades into the sky. */
const FADE = 0.72;
interface Focus { far: number; dim: number; at: Vec3; half: Vec3 }
const NO_FOCUS: Focus = { far: 0, dim: 0, at: [0, 0, 0], half: [99, 99, 99] };

function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

/** Starts the world, or resolves to null where WebGL 2 is missing. */
export async function createWorld(options: WorldOptions): Promise<World | null> {
  const density = Math.min(window.devicePixelRatio || 1, QUALITY[0].ratio);
  const antialias = density < 2 || window.innerWidth * window.innerHeight * density ** 2 < SMOOTHED_PIXELS;
  const gl = options.canvas.getContext('webgl2', { antialias, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const [tiles, sheet] = await Promise.all([loadImage(TILES_URL), loadImage(MOBS_URL)]);
  return new World(gl, options, tiles, sheet);
}

export class World {
  private grid: Grid = buildIsland();
  private program: WebGLProgram;
  private lineProgram: WebGLProgram;
  private entities: Entities;
  private depthProgram: WebGLProgram;
  private shadow: { frame: WebGLFramebuffer; texture: WebGLTexture };
  private printProgram: WebGLProgram;
  private album: { frame: WebGLFramebuffer; texture: WebGLTexture };
  private rehearsed = false;
  private focus: Focus = { ...NO_FOCUS };
  private focused = performance.now();
  /** False for the small scenes on phones, which have nothing round them. */
  protected fades = true;
  private chunks: { still: Mesh; moving: Mesh }[];
  private clouds: Mesh;
  private cubes = new Map<Tile, Mesh>();
  private scratch: Mesh;
  private lines: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer };

  private camera: Camera | null = null;
  /** The visitor's own turn of the view, on top of the page's camera. */
  private spin = 0;
  private tilt = 0;
  private swaying: boolean;
  private scene: string | null = null;
  private finale = false;
  private rockets: { p: Vec3; top: number; tile: Tile }[] = [];
  private times = new Map(ACTS.map((act) => [act.slug, act.start]));
  private sun: Mat4 = new Float32Array(16);
  /** The sun as it was when the shadows were last drawn. */
  private shadowSun: Mat4 = new Float32Array(16);
  // What the acts asked for this frame.
  private mobs: [ModelName, Pose][] = [];
  private loose: { tile: Tile; model: Mat4; glow: boolean }[] = [];
  private sprites: { row: number; p: Vec3; size: number }[] = [];
  private hitboxes: { low: Vec3; high: Vec3; color: [number, number, number]; weight: number; shown: number }[] = [];
  /** How far each act's hitboxes have faded in. They only show in the act's own scene. */
  private boxed = new Map<string, number>();
  private prints: { frame: number; at: Vec3; size: number }[] = [];
  private exposure: { frame: number; eye: Vec3; target: Vec3; sky: [number, number, number] } | null = null;
  private signs: { line: Line; at: Vec3 }[] = [];
  private written = '';
  private caption: { lines: Line[]; at: Vec3 } | null = null;
  /** Who a phone's camera leans towards, and how far it has leaned. */
  private star: Vec3 | null = null;
  private lean: Vec3 = [0, 0, 0];
  /** The camera has all but stopped, so there is time to read. */
  private arrived = true;
  private bookEnds = 0;
  private vp: Mat4 = new Float32Array(16);
  private eye: Vec3 = [0, 0, 0];

  private steps = qualitySteps();
  private quality = 0;
  /** Frames slower than this are worth doing something about. */
  private limit = SLOW_MS;
  /** Drawing as little as allowed for a moment, to see whether that is any faster. */
  private trial: { from: number; pace: number } | null = null;
  private judged = { frames: 0, ms: 0 };
  private frames = 0;
  /** What a still frame was drawn from, to tell when it needs drawing again. */
  private stillOf = '';
  private uniforms = new Map<WebGLProgram, Uniforms>();
  private sink = new Sink();
  private particles: Particle[] = [];

  private walking = false;
  /** How far the eyes still trail behind feet that have just gone up a step. */
  private lag = 0;
  private body = { p: [...SPAWN] as Vec3, vy: 0, grounded: false, yaw: 0, pitch: 0 };
  private keys = new Set<string>();
  private near: string | null = null;

  private clock = 0;
  private last = 0;
  private running = false;
  private raf = 0;
  private track = railway();
  private cart = { at: 26, dir: 1 };
  private gl: WebGL2RenderingContext;
  private o: WorldOptions;

  constructor(gl: WebGL2RenderingContext, options: WorldOptions, tiles: HTMLImageElement, sheet: HTMLImageElement) {
    this.gl = gl;
    this.o = options;
    this.swaying = !options.reducedMotion;
    this.program = this.compile(VERT, FRAG);
    this.depthProgram = this.compile(VERT, DEPTH_FRAG);
    this.shadow = this.makeShadowMap();
    this.album = this.makeAlbum();
    this.printProgram = this.compile(PRINT_VERT, PRINT_FRAG);
    this.lineProgram = this.compile(LINE_VERT, LINE_FRAG);
    this.entities = new Entities(gl, (v, f) => this.compile(v, f), sheet);
    this.uploadTiles(tiles);
    this.chunks = Array.from({ length: CHUNKS }, () => ({ still: this.makeBuffer(), moving: this.makeBuffer() }));
    this.clouds = this.makeBuffer();
    this.scratch = this.makeBuffer();
    this.fillProps();

    const vao = gl.createVertexArray()!, buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    this.lines = { vao, buffer };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.frontFace(gl.CW);
    this.bindPointer();
    this.bindWalk();
    options.canvas.addEventListener('webglcontextlost', () => { this.stop(); options.onLost(); });
  }

  // ── Setup ────────────────────────────────────────────────────────────

  private compile(vert: string, frag: string): WebGLProgram {
    const { gl } = this;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed');
    const found: Uniforms = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(program, i)!;
      found[name] = gl.getUniformLocation(program, name);
    }
    this.uniforms.set(program, found);
    return program;
  }

  private uploadTiles(image: HTMLImageElement): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 16, 16, TILE_COUNT, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    // One level only: further down, cut-out leaves and rails fade to nothing.
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 1);
  }

  private makeShadowMap() {
    const { gl } = this;
    const texture = gl.createTexture()!, frame = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    ]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { frame, texture };
  }

  /** One strip of texture that holds every picture on the wall, side by side. */
  private makeAlbum() {
    const { gl } = this;
    const texture = gl.createTexture()!, frame = gl.createFramebuffer()!, depth = gl.createRenderbuffer();
    const width = PRINT * FRAMES.length;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, PRINT, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, PRINT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { frame, texture };
  }

  private makeBuffer(): Mesh {
    const { gl } = this;
    const vao = gl.createVertexArray()!, buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [[0, 3, 0], [1, 2, 12], [2, 1, 20], [3, 1, 24]].forEach(([loc, size, offset]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, offset);
    });
    return { vao, buffer, count: 0 };
  }

  private upload(target: { buffer: WebGLBuffer; count: number }, data: Float32Array): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    target.count = data.length / STRIDE;
  }

  private fillProps(): void {
    const build = (mesh: Mesh, parts: [Parameters<typeof tile>[0], Box][], light = 0) => {
      const out = new Sink();
      for (const [name, box] of parts) for (const f of FACES) pushFace(out, f, 0, 0, 0, box, tile(name), light ? light + f.shade * 0.2 : f.shade);
      this.upload(mesh, out.view());
    };
    const cloud = (x: number, y: number, z: number, w: number, d: number): [Parameters<typeof tile>[0], Box] =>
      ['white_concrete', [x * 16, y * 16, z * 16, (x + w) * 16, (y + 1.4) * 16, (z + d) * 16]];
    build(this.clouds, [
      cloud(-40, 14, -52, 13, 6), cloud(-35, 14, -55, 9, 4), cloud(12, 20, -66, 15, 6), cloud(18, 20, -69, 9, 4),
      cloud(46, 2, -30, 12, 6), cloud(51, 2, -34, 8, 5), cloud(20, -20, -24, 12, 5),
    ], 1.02);
  }

  /** A loose block centred on the origin, made the first time it is asked for. */
  private cube(name: Tile): Mesh {
    let mesh = this.cubes.get(name);
    if (!mesh) {
      const out = new Sink();
      for (const f of FACES) pushFace(out, f, 0, 0, 0, [-8, -8, -8, 8, 8, 8], tile(name), f.shade);
      mesh = this.makeBuffer();
      this.upload(mesh, out.view());
      this.cubes.set(name, mesh);
    }
    return mesh;
  }

  // ── Lifecycle ────────────────────────────────────────────────────────

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.judged = { frames: 0, ms: 0 };
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      // The first frame can be stamped a moment before start() was called.
      const ms = Math.max(0, now - this.last);
      if (ms < LEAST_MS && this.frames) return;
      this.last = now;
      this.judge(ms);
      this.step(Math.min(ms / 1000, 0.05));
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  /**
   * Drops the quality a notch if frames come too slowly, but only where that
   * helps. A phone saving its battery shows 30 frames a second however little
   * there is to draw, and should keep its sharp picture.
   */
  private judge(ms: number): void {
    const { judged } = this;
    // Long gaps are the page loading or the tab waking up, not the drawing.
    if (this.frames < 20 || ms > 250) return;
    judged.frames += 1;
    // The first few after a change of size are slow for that reason alone.
    if (judged.frames <= SETTLING_FRAMES) return;
    judged.ms += ms;
    const counted = judged.frames - SETTLING_FRAMES;
    if (counted < (this.trial ? TRIAL_FRAMES : JUDGED_FRAMES)) return;
    const pace = judged.ms / counted, last = this.steps.length - 1;
    this.judged = { frames: 0, ms: 0 };
    if (this.trial) {
      const { from, pace: before } = this.trial;
      const helped = pace < before * 0.85;
      this.quality = helped ? from + 1 : from;
      if (!helped) this.limit = before * 1.25;
      this.trial = null;
    } else if (pace > this.limit && this.quality < last) {
      this.trial = { from: this.quality, pace };
      this.quality = last;
    }
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private puff(cell: Cell, block: number, count: number): void {
    const def = BLOCKS[block]!;
    for (let i = 0; i < count && this.particles.length < 700; i++) {
      this.particles.push({
        p: cell.map((c) => c + Math.random()) as Vec3,
        v: [(Math.random() - 0.5) * 4, Math.random() * 4.5, (Math.random() - 0.5) * 4],
        life: 0.5 + Math.random() * 0.5, age: 0, gravity: 16,
        tiles: [def.tiles[0]], u: Math.floor(Math.random() * 12) / 16, w: Math.floor(Math.random() * 12) / 16, span: 0.2,
        size: 0.09 + Math.random() * 0.08,
      });
    }
  }

  // ── Input ────────────────────────────────────────────────────────────

  private bindPointer(): void {
    const { canvas } = this.o;
    let press: { x: number; y: number; dragging: boolean } | null = null;
    canvas.style.cursor = 'grab';

    canvas.addEventListener('pointerdown', (e) => {
      if (this.walking || e.button !== 0) return;
      press = { x: e.clientX, y: e.clientY, dragging: false };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.walking || !press) return;
      if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
        press.dragging = true;
        this.settleSway();
        canvas.style.cursor = 'grabbing';
      }
      if (!press.dragging) return;
      const [min, max] = this.o.rig().spin;
      this.spin = Math.min(max, Math.max(min, this.spin - (e.clientX - press.x) * 0.008));
      // Vertical touch drags belong to the page scroll.
      if (e.pointerType === 'mouse') this.tilt = Math.min(0.9, Math.max(-0.9, this.tilt + (e.clientY - press.y) * 0.006));
      press.x = e.clientX;
      press.y = e.clientY;
    });
    const release = () => { press = null; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  }

  /** Holds the camera wherever the idle sway had carried it. */
  private settleSway(): void {
    if (!this.swaying) return;
    this.spin += this.sway();
    this.swaying = false;
  }
  private sway(): number {
    return this.swaying ? Math.sin(this.clock * 0.25) * 0.12 : 0;
  }

  private bindWalk(): void {
    const { canvas } = this.o;
    document.addEventListener('pointerlockchange', () => {
      this.walking = document.pointerLockElement === canvas;
      this.keys.clear();
      if (!this.walking) this.setNear(null);
      this.o.onWalkChange(this.walking);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.walking) return;
      this.body.yaw -= e.movementX * 0.0024;
      this.body.pitch = Math.min(1.55, Math.max(-1.55, this.body.pitch + e.movementY * 0.0024));
    });
    document.addEventListener('contextmenu', (e) => { if (this.walking) e.preventDefault(); });
    // The wheel would scroll the page out from under the walker.
    canvas.addEventListener('wheel', (e) => { if (this.walking) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', (e) => {
      if (!this.walking) return;
      if (e.code === 'KeyE' && this.near) {
        this.o.onVisit(this.near);
        document.exitPointerLock();
        return;
      }
      if (/^(Key[WASD]|Arrow|Space|Shift)/.test(e.code)) {
        this.keys.add(e.code);
        e.preventDefault();
      }
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  /** Must be called from a click: browsers only lock the pointer on a gesture. */
  walk(): void {
    this.body = { p: [...SPAWN] as Vec3, vy: 0, grounded: false, yaw: 0, pitch: 0.05 };
    void this.o.canvas.requestPointerLock();
  }

  // ── Simulation ───────────────────────────────────────────────────────

  private step(dt: number): void {
    if (!this.o.reducedMotion) {
      this.clock += dt;
      this.moveCart(dt);
    }
    if (!this.walking) this.moveCamera(dt);
    this.perform(this.o.reducedMotion ? 0 : dt);
    if (this.walking) this.moveBody(dt);

    for (const p of this.particles) {
      p.age += dt;
      p.v[1] -= p.gravity * dt;
      for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  private moveCart(dt: number): void {
    const { cart, track } = this;
    const n = track.length;
    const ahead = cart.at + cart.dir * 0.75;
    // Missing rail or a block on the line: turn round, as a real cart would bounce.
    if (this.grid.get(...track[((Math.round(ahead) % n) + n) % n]) !== RAIL) cart.dir *= -1;
    cart.at = (cart.at + cart.dir * dt * 4.2 + n) % n;
  }

  private cartPose(): { x: number; y: number; z: number; yaw: number; pitch: number } {
    const { track } = this;
    const n = track.length;
    const cell = (i: number) => track[((i % n) + n) % n];
    // Halfway up its block on a slope, where the next rail along is higher.
    const centre = (i: number): Vec3 => {
      const [x, y, z] = cell(i);
      const climbs = cell(i - 1)[1] > y || cell(i + 1)[1] > y;
      return [x + 0.5, y + (climbs ? 0.5 : 0), z + 0.5];
    };
    const sample = (t: number) => {
      const i = Math.floor(t), a = centre(i), b = centre(i + 1);
      return a.map((v, k) => v + (b[k] - v) * (t - i));
    };
    // Two points straddling the cart round the corners off.
    const a = sample(this.cart.at - 0.45), b = sample(this.cart.at + 0.45);
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), pitch: -Math.atan2(b[1] - a[1], flat) };
  }

  /** Runs every act, watched or not, so the whole place is always busy. */
  private perform(dt: number, moment?: number): void {
    this.mobs = []; this.loose = []; this.sprites = []; this.hitboxes = []; this.signs = []; this.prints = [];
    this.caption = this.star = null;
    const watching = this.walking ? this.near : this.scene;
    const roomy = this.o.roomy();
    let tally: [string, Tally[]] | null = null;
    for (const act of ACTS) {
      if (moment != null && !act.rehearse) continue;
      const t = moment ?? (this.o.reducedMotion ? act.still : this.times.get(act.slug)! + dt);
      this.times.set(act.slug, t);
      const watched = watching === act.slug;
      const shown = this.o.reducedMotion ? +watched : Math.min(1, Math.max(0, (this.boxed.get(act.slug) ?? 0) + (watched ? dt : -dt) / BOX_FADE));
      this.boxed.set(act.slug, shown);
      const stage: Stage = {
        mob: (name, pose) => this.mobs.push([name, { ...pose, y: pose.y - this.sunk(pose) }]),
        block: (name, x, y, z, size = 1, yaw = 0, glow = false) => this.loose.push({ tile: name, glow, model: [translation(x, y, z), rotateY(yaw), scale(size)].reduce(multiply) }),
        sprite: (name, x, y, z, size) => this.sprites.push({ row: tile(name), p: [x, y, z], size: size / 2 }),
        box: (low, high, color, weight = 1) => this.hitboxes.push({ low, high, color, weight, shown }),
        emit: (names, p, v, life, size, gravity = 0) => {
          if (this.particles.length < 900) this.particles.push({ p, v, life, size, gravity, age: 0, tiles: names.map(tile), u: 0, w: 0, span: 1 });
        },
        swap: (cell, from, to) => {
          const now = this.grid.get(...cell);
          if (now !== id(to) && from.some((name) => id(name) === now)) this.grid.set(...cell, id(to));
        },
        snap: (frame, eye, target, sky) => { this.exposure = { frame, eye, target, sky }; },
        picture: (frame, at, size) => this.prints.push({ frame, at, size }),
        crumbs: (cell, block, count) => this.puff(cell, id(block), count),
        tag: (line, at) => { if (watched && roomy) this.signs.push({ line, at }); },
        caption: (lines, at) => { if (watched && roomy) this.caption = { lines, at }; },
        tally: (title, rows) => { if (watched && roomy) tally = [title, rows]; },
        note: (line, at) => { if (watched && !roomy && this.arrived && line.text) this.caption = { lines: [line], at }; },
        watch: (at) => { if (watched && !roomy) this.star = at; },
      };
      act.play(stage, t, dt, watched);
    }

    const cart = this.cartPose();
    const forward = cart.yaw + (this.cart.dir < 0 ? Math.PI : 0);
    this.mobs.push(['minecart', { x: cart.x, y: cart.y + 0.12, z: cart.z, yaw: cart.yaw + Math.PI / 2 }]);
    // Kenneth cannot be on the train and at the farm; a pig minds his seat.
    if (watching === 'minecraft-agent') this.mobs.push(['pig', { x: cart.x, y: cart.y + 0.2, z: cart.z, yaw: forward }]);
    else this.mobs.push(['kenneth_sitting', { x: cart.x, y: cart.y + 0.25, z: cart.z, yaw: forward }]);
    this.crowd();
    if (dt && this.finale && !this.walking) this.fireworks(dt);
    this.writeTally(tally);
  }

  /** Paths and farmland are a pixel lower than other ground, and so is whoever stands there. */
  private sunk({ x, y, z }: Pose): number {
    const top = Math.floor(y + 0.001);
    const { name } = BLOCKS[this.grid.get(Math.floor(x), top - 1, Math.floor(z))] ?? {};
    return y - top < 0.5 && (name === 'path' || name === 'farmland') ? 1 / 16 : 0;
  }

  /** Birds with nowhere in particular to be. */
  private crowd(): void {
    // Walk a few steps, stop, peck. Each walk is six whole steps, so the legs
    // come to rest together and the feet keep pace with the ground.
    const WALK = 3.7, REST = 2, TURN = 2.6, STEPS = 6;
    for (const [k, [x, y, z]] of ([[-9.5, 1, 0.8], [25.4, 1, 8.2], [4.4, -1, 24], [6, 8, -11.2]] as const).entries()) {
      const t = this.clock + k * 1.7, phase = t % (WALK + REST), rest = phase - WALK;
      const walked = Math.floor(t / (WALK + REST)) + Math.min(phase / WALK, 1);
      const a = walked * TURN + k * 2;
      this.mobs.push(['chicken', {
        x: x + Math.cos(a) * 0.9, y, z: z + Math.sin(a) * 0.6,
        yaw: Math.atan2(-0.9 * Math.sin(a), 0.6 * Math.cos(a)),
        stride: walked * STEPS * Math.PI,
        peck: rest > 0 ? Math.max(0, Math.sin(rest * 3 * Math.PI)) * 1.4 : 0,
      }]);
    }
  }

  /** Rockets from all over the islands, for reaching the end. */
  private fireworks(dt: number): void {
    if (Math.random() < dt * 1.5) {
      const [x, y, z] = [[-8, 1, 6], [24, 1, 9], [7, -1, 23], [4, 8, -11], [22, 8, -16], [-12, 5, -18], [23, -1, 21]][Math.floor(Math.random() * 7)];
      const colours: Tile[] = ['spark_red', 'spark_gold', 'spark_blue', 'spark_lime'];
      this.rockets.push({ p: [x, y, z], top: y + 13 + Math.random() * 7, tile: colours[Math.floor(Math.random() * 4)] });
    }
    const spark = (p: Vec3, v: Vec3, life: number, size: number, tiles: Tile[], gravity: number) => {
      if (this.particles.length < 900) this.particles.push({ p, v, life, size, gravity, age: 0, tiles: tiles.map(tile), u: 0, w: 0, span: 1 });
    };
    for (const r of this.rockets) {
      r.p[1] += dt * 17;
      this.sprites.push({ row: tile('item_firework_rocket'), p: [...r.p] as Vec3, size: 0.4 });
      if (Math.random() < dt * 60) spark([...r.p] as Vec3, [0, -1, 0], 0.6, 0.18, ['spark_1', 'spark_5', 'spark_7'], 0);
      if (r.p[1] < r.top) continue;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.28, c = 2 * Math.random() - 1, s = Math.sqrt(1 - c * c), speed = 5.5 + Math.random();
        spark([...r.p] as Vec3, [s * Math.cos(a) * speed, c * speed + 1, s * Math.sin(a) * speed], 1 + Math.random() * 0.5, 0.36, [r.tile, r.tile, 'spark_5', 'spark_7'], 3.5);
      }
    }
    this.rockets = this.rockets.filter((r) => r.p[1] < r.top);
  }

  private enterScene(scene: string | null): void {
    if (scene === this.scene) return;
    this.scene = scene;
    const act = ACTS.find((a) => a.slug === scene);
    if (act?.restarts) this.times.set(act.slug, act.again?.(this.times.get(act.slug)!) ?? act.start);
  }

  private moveCamera(dt: number): void {
    const { shot, area, scene, finale, bookEnds } = this.o.rig();
    this.finale = finale;
    this.bookEnds = bookEnds;
    this.enterScene(scene);
    const { canvas } = this.o;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const span = 2 * Math.tan(FOV / 2);
    // Slow and only part of the way, so the picture drifts and never chases.
    const drift = this.o.reducedMotion ? 0 : 1 - Math.exp(-dt * 1.8);
    this.lean = this.lean.map((v, i) => v + ((this.star ? (this.star[i] - shot.target[i]) * LEAN : 0) - v) * drift) as Vec3;
    const goal: Camera = {
      target: shot.target.map((v, i) => v + this.lean[i]) as Vec3, yaw: shot.yaw, pitch: shot.pitch,
      distance: Math.max(shot.size[0] / (area.w * aspect * span), shot.size[1] / (area.h * span)),
      x: area.x * 2 - 1, y: 1 - area.y * 2,
    };
    const now = this.camera;
    if (!now || this.o.reducedMotion) { this.camera = goal; return; }
    // The page sets where the camera should be; this takes the steps out of the wheel.
    const k = 1 - Math.exp(-dt * 9);
    const ease = (a: number, b: number) => a + (b - a) * k;
    const moved = Math.abs(goal.distance - now.distance) + Math.hypot(...goal.target.map((v, i) => v - now.target[i]));
    this.arrived = moved < 1.2;
    if (moved > 0.5) { this.spin -= this.spin * k * 0.5; this.tilt -= this.tilt * k * 0.5; }
    this.camera = {
      target: now.target.map((v, i) => ease(v, goal.target[i])) as Vec3,
      yaw: ease(now.yaw, goal.yaw), pitch: ease(now.pitch, goal.pitch), distance: ease(now.distance, goal.distance),
      x: ease(now.x, goal.x), y: ease(now.y, goal.y),
    };
  }

  /** The top of the highest thing a body standing at `p` would overlap, or null if it fits. */
  private bump(p: Vec3): number | null {
    let top: number | null = null;
    const low = p.map((v, i) => (i === 1 ? v : v - HALF_WIDTH) + 1e-4), high = p.map((v, i) => v + (i === 1 ? TALL : HALF_WIDTH) - 1e-4);
    // From one block further down, for fences, which reach up into the block above.
    for (let x = Math.floor(low[0]); x <= Math.floor(high[0]); x++)
      for (let y = Math.floor(low[1]) - 1; y <= Math.floor(high[1]); y++)
        for (let z = Math.floor(low[2]); z <= Math.floor(high[2]); z++)
          for (const b of solidsAt(this.grid, x, y, z)) {
            const cell = [x, y, z];
            if (cell.every((c, i) => c + b[i] / 16 < high[i] && c + b[i + 3] / 16 > low[i])) top = Math.max(top ?? -Infinity, y + b[4] / 16);
          }
    return top;
  }

  private moveBody(dt: number): void {
    const { body, keys } = this;
    const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
    const forward = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    const speed = (on('ShiftLeft', 'ShiftRight') ? SPRINT : WALK) / (Math.hypot(forward, side) || 1);
    const sin = Math.sin(body.yaw), cos = Math.cos(body.yaw);
    const dx = (-sin * forward + cos * side) * speed * dt;
    const dz = (-cos * forward - sin * side) * speed * dt;

    /** Moves along one axis if there is room; otherwise says how high the obstacle is. */
    const move = (axis: number, by: number): number | null => {
      const next = [...body.p] as Vec3;
      next[axis] += by;
      const top = this.bump(next);
      if (top === null) body.p = next;
      return top;
    };
    // One axis at a time, so walls are slid along rather than stuck to.
    for (const [axis, by] of [[0, dx], [2, dz]]) {
      const top = by ? move(axis, by) : null;
      if (top === null || !body.grounded) continue;
      const raised = [...body.p] as Vec3;
      raised[axis] += by;
      raised[1] = top;
      const rise = top - body.p[1];
      if (rise > 1.001 || this.bump(raised) !== null) continue;
      // Slabs and stairs are walked up. A whole block is jumped, as with the game's auto-jump.
      if (rise <= STEP) { body.p = raised; this.lag += rise; } else body.vy = JUMP;
    }
    this.lag *= Math.exp(-dt * 14);
    if (on('Space') && body.grounded) body.vy = JUMP;
    // The average over the frame, so a jump is as high at 30 frames a second as at 144.
    const before = body.vy;
    body.vy = Math.max(-40, before - GRAVITY * dt);
    const by = ((before + body.vy) / 2) * dt, falling = by < 0, floor = move(1, by);
    if (floor === null) body.grounded = false;
    else {
      if (falling) { body.p[1] = floor; body.grounded = true; }
      body.vy = 0;
    }
    if (body.p[1] < -28) { body.p = [...SPAWN] as Vec3; body.vy = 0; }

    let best: string | null = null, reach = 7;
    for (const { slug, spot } of LANDMARKS) {
      const d = Math.hypot(spot[0] - body.p[0], spot[1] - body.p[2]);
      if (d < reach) { reach = d; best = slug; }
    }
    this.setNear(best);
  }

  private setNear(slug: string | null): void {
    if (slug === this.near) return;
    this.near = slug;
    this.o.onNear(slug);
  }

  // ── Drawing ──────────────────────────────────────────────────────────

  private aim(aspect: number): void {
    if (this.walking) {
      const { p, yaw, pitch } = this.body;
      this.eye = [p[0], p[1] + EYE - this.lag, p[2]];
      this.vp = multiply(perspective(SIGHT, aspect, 0.05, 200), view(this.eye, yaw, pitch));
      return;
    }
    const c = this.camera!;
    const yaw = c.yaw + this.spin + this.sway(), pitch = Math.min(1.35, Math.max(-0.5, c.pitch + this.tilt));
    // On load the camera settles in from a little further out.
    const settle = this.o.reducedMotion || this.o.takesOver ? 0 : (1 - Math.min(1, this.clock / INTRO_SECONDS)) ** 3;
    const distance = c.distance * (1 + settle * 0.3);
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    this.eye = c.target.map((t, i) => t + back[i] * distance) as Vec3;
    this.vp = multiply(perspective(FOV, aspect, 1, 400, c.x, c.y), view(this.eye, yaw, pitch));
  }

  private remesh(all = true): void {
    const from = performance.now();
    for (const i of this.grid.dirty) {
      const { still, moving } = meshChunk(this.grid, i);
      this.upload(this.chunks[i].still, still);
      this.upload(this.chunks[i].moving, moving);
      // How tall it is, for telling whether it is in view.
      let low = Infinity, high = -Infinity;
      for (const part of [still, moving]) for (let k = 1; k < part.length; k += STRIDE) { if (part[k] < low) low = part[k]; if (part[k] > high) high = part[k]; }
      this.chunks[i].still.low = low;
      this.chunks[i].still.high = high;
      this.grid.dirty.delete(i);
      if (!all && performance.now() - from > MESHING_MS) return;
    }
  }

  /** Plays the moments that lead up to the first frame, so the pictures are already on the wall. */
  private rehearse(): void {
    this.rehearsed = true;
    for (const act of ACTS) for (const t of act.rehearse ?? []) {
      this.perform(0, t);
      this.remesh();
      this.entities.pose(this.mobs, () => true);
      this.drawShadows();
      if (this.exposure) this.develop();
    }
    for (const act of ACTS) if (act.rehearse) this.times.set(act.slug, act.start);
    this.perform(0);
    this.remesh();
  }

  private setFocus({ far, dim, at, half }: Focus): void {
    const { gl } = this;
    for (const [program, u] of this.uniforms) {
      if (!u.far && !u.dim) continue;
      gl.useProgram(program);
      if (u.dim) gl.uniform1f(u.dim, dim);
      if (!u.far) continue;
      gl.uniform1f(u.far, far);
      gl.uniform3fv(u.focusAt, at);
      gl.uniform3fv(u.focusHalf, half);
    }
  }

  /** Brings the scene being read forward, a little more each frame. */
  private refocus(): void {
    const now = performance.now(), dt = Math.min(0.05, (now - this.focused) / 1000), f = this.focus;
    const k = this.o.reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
    this.focused = now;
    const piece = this.walking || !this.scene ? undefined : PIECES[this.scene];
    // Bifrost stands alone: a ghost of the library's roof would cross its corner.
    const alone = this.scene === 'bifrost';
    if (piece) {
      const [a, b, c, d, , e] = piece.box, j = f.far < 0.03 ? 1 : k;
      const at: Vec3 = [(a + d + 1) / 2, b + 4, (c + e + 1) / 2], half: Vec3 = [(d + 1 - a) / 2, 12, (e + 1 - c) / 2];
      f.at = f.at.map((v, i) => v + (at[i] - v) * j) as Vec3;
      f.half = f.half.map((v, i) => v + (half[i] - v) * j) as Vec3;
    }
    f.far += ((piece ? (alone ? 1 : FADE) : 0) - f.far) * k;
    f.dim += ((piece && !alone ? FADE : 0) - f.dim) * k;
    this.setFocus(f);
  }

  private render(): void {
    const { gl } = this;
    const { canvas } = this.o;
    if (this.fades) this.refocus();
    const ratio = Math.min(window.devicePixelRatio || 1, this.steps[this.quality].ratio);
    const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    this.remesh(!this.frames);
    this.aim(width / height);
    this.sun = this.walking
      ? sunMatrix(this.body.p, 26)
      : sunMatrix(this.camera!.target, Math.min(48, Math.max(17, this.camera!.distance * 0.42)));
    if (!this.rehearsed) this.rehearse();
    // With no motion there is nothing to redraw until the page scrolls or turns.
    if (this.o.reducedMotion && !this.walking) {
      const now = [...this.vp, width, height, this.scene].join();
      if (now === this.stillOf) return;
      this.stillOf = now;
    }
    this.entities.pose(this.mobs, this.exposure ? () => true : (x, y, z) => this.sees(this.vp, x - 2, y - 2, z - 2, x + 2, y + 2, z + 2));
    if (this.frames % this.steps[this.quality].shadows === 0 || this.exposure) { this.shadowSun = this.sun; this.drawShadows(); }
    this.sun = this.shadowSun;
    this.frames += 1;
    if (this.exposure) this.develop();

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { useBlocks, draw, uniform } = this.brush();
    this.drawSolid();
    this.drawPrints();

    useBlocks(0.92, true);
    gl.uniformMatrix4fv(uniform('model'), false, translation(Math.sin(this.clock * 0.02) * 8, 0, 0));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Half-faded clouds look like panes of glass, so away from the opening they go completely.
    if (this.fades && this.focus.far >= 0.01) gl.uniform1f(uniform('far'), Math.min(1, this.focus.far / FADE));
    draw(this.clouds);
    if (this.fades) gl.uniform1f(uniform('far'), this.focus.far);
    useBlocks(0.84);
    gl.uniform1f(uniform('frame'), Math.floor(this.clock / FRAME_SECONDS) % FRAME_COUNT);
    this.eachChunk(this.vp, ({ moving }) => { if (moving.count) draw(moving); });
    gl.disable(gl.BLEND);

    this.drawOverlays(useBlocks, draw);
    this.placeTags(width / ratio, height / ratio);
  }

  /** Whether any of a box could be on screen. Cheap, and wrong only by saying yes. */
  private sees(m: Mat4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
    for (const axis of [0, 1]) for (const side of [1, -1]) {
      // The corner furthest towards this edge of the screen is out, so all of them are.
      const a = m[3] + side * m[axis], b = m[7] + side * m[4 + axis], c = m[11] + side * m[8 + axis], d = m[15] + side * m[12 + axis];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + d < 0) return false;
    }
    return true;
  }

  private eachChunk(seenBy: Mat4, draw: (chunk: { still: Mesh; moving: Mesh }) => void): void {
    const across = Math.ceil(SIZE[0] / CHUNK);
    this.chunks.forEach((chunk, i) => {
      const { count, low = 0, high = 0 } = chunk.still;
      if (!count && !chunk.moving.count) return;
      const x = MIN[0] + (i % across) * CHUNK, z = MIN[2] + Math.floor(i / across) * CHUNK;
      if (this.sees(seenBy, x, low, z, x + CHUNK, high, z + CHUNK)) draw(chunk);
    });
  }

  private brush() {
    const { gl, program } = this;
    const uniforms = this.uniforms.get(program)!;
    const uniform = (name: string) => uniforms[name];
    const useBlocks = (alpha = 1, plain = false) => {
      gl.useProgram(program);
      gl.uniformMatrix4fv(uniform('vp'), false, this.vp);
      gl.uniformMatrix4fv(uniform('sun'), false, this.sun);
      gl.uniform1i(uniform('tex'), 0);
      gl.uniform1i(uniform('shade'), 2);
      gl.uniform1f(uniform('alpha'), alpha);
      gl.uniform1f(uniform('frame'), 0);
      gl.uniform1i(uniform('plain'), plain ? 1 : 0);
      gl.uniformMatrix4fv(uniform('model'), false, IDENTITY);
    };
    const draw = (mesh: Mesh) => {
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    };
    return { uniform, useBlocks, draw };
  }

  /** Blocks, props, pictures and mobs: everything that is not see-through. */
  private drawSolid(): void {
    const { useBlocks, draw, uniform } = this.brush();
    useBlocks();
    this.eachChunk(this.vp, ({ still }) => draw(still));
    this.drawProps(uniform('model'), uniform('plain'));
    this.entities.draw(this.vp, this.sun, false);
  }

  /** Takes the picture an act asked for: the same world, from the observer's side. */
  private develop(): void {
    const { gl } = this;
    const { frame, eye, target, sky } = this.exposure!;
    this.exposure = null;
    const [dx, dy, dz] = target.map((v, i) => v - eye[i]);
    const seen = this.vp;
    if (this.fades) this.setFocus(NO_FOCUS);
    this.vp = multiply(perspective(0.86, 1, 0.3, 60), view(eye, Math.atan2(-dx, -dz), -Math.atan2(dy, Math.hypot(dx, dz))));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.album.frame);
    gl.viewport(frame * PRINT, 0, PRINT, PRINT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(frame * PRINT, 0, PRINT, PRINT);
    gl.clearColor(...sky, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawSolid();
    this.beams(true);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.fades) this.setFocus(this.focus);
    this.vp = seen;
  }

  private drawPrints(): void {
    const { gl } = this;
    if (!this.prints.length) return;
    const uniforms = this.uniforms.get(this.printProgram)!;
    gl.useProgram(this.printProgram);
    gl.uniformMatrix4fv(uniforms.vp, false, this.vp);
    gl.uniform1i(uniforms.prints, 3);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.album.texture);
    for (const { frame, at: [x, y, z], size } of this.prints) {
      const h = size / 2, out: number[] = [];
      for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) out.push(x + a * h, y + b * h, z, (a + 1) / 2, (b + 1) / 2, 0, 1);
      this.upload(this.scratch, new Float32Array(out));
      gl.uniform1f(uniforms.frame, frame);
      gl.bindVertexArray(this.scratch.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  /** One pass from the sun's point of view, depth only. */
  private drawShadows(): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.frame);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(this.depthProgram);
    const { model, vp, tex } = this.uniforms.get(this.depthProgram)!;
    gl.uniformMatrix4fv(vp, false, this.sun);
    gl.uniform1i(tex, 0);
    gl.uniformMatrix4fv(model, false, IDENTITY);
    this.eachChunk(this.sun, ({ still }) => {
      gl.bindVertexArray(still.vao);
      gl.drawArrays(gl.TRIANGLES, 0, still.count);
    });
    this.drawProps(model, null);
    this.entities.draw(this.sun, this.sun, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // The entity sheet sits on unit 1; leave unit 2 holding the finished map.
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.texture);
  }

  /** Any loose blocks the acts are using. */
  private drawProps(model: WebGLUniformLocation | null, plain: WebGLUniformLocation | null): void {
    const { gl } = this;
    const show = (mesh: Mesh, at: Mat4) => {
      gl.uniformMatrix4fv(model, false, at);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    };
    for (const { tile: name, model: at, glow } of this.loose) {
      if (plain) gl.uniform1i(plain, glow ? 1 : 0);
      show(this.cube(name), at);
    }
    if (plain) gl.uniform1i(plain, 0);
  }


  private drawOverlays(useBlocks: (alpha?: number, plain?: boolean) => void, draw: (mesh: Mesh) => void): void {
    if (this.particles.length || this.sprites.length) {
      const out = this.sink.clear();
      const axis = (k: number) => { const a = [this.vp[k], this.vp[4 + k], this.vp[8 + k]], n = Math.hypot(...a); return a.map((v) => v / n); };
      const [rx, ry, rz] = axis(0), [ux, uy, uz] = axis(1);
      const quad = ([x, y, z]: Vec3, s: number, row: number, u: number, w: number, span: number, light: number) => {
        for (const i of CARD) {
          const a = i === 1 || i === 2 ? 1 : 0, b = i >= 2 ? 1 : 0, h = (a * 2 - 1) * s, v = (1 - b * 2) * s;
          out.vertex(x + rx * h + ux * v, y + ry * h + uy * v, z + rz * h + uz * v, u + a * span, w + b * span, row, light);
        }
      };
      for (const q of this.particles) quad(q.p, q.size, q.tiles[Math.min(q.tiles.length - 1, Math.floor((q.age / q.life) * q.tiles.length))], q.u, q.w, q.span, q.span === 1 ? 1 : 0.9);
      for (const q of this.sprites) quad(q.p, q.size, q.row, 0, 0, 1, 1);
      useBlocks(1, true);
      this.upload(this.scratch, out.view());
      draw(this.scratch);
    }
    this.beams();
  }

  /** Box outlines with some weight to them: twelve thin bars each, lit from nowhere. A photo always has them. */
  private beams(photo = false): void {
    const boxes = photo ? this.hitboxes : this.hitboxes.filter((box) => box.shown);
    if (!boxes.length) return;
    const { gl } = this;
    const out: number[] = [];
    for (const { low: a, high: b, color, weight, shown } of boxes) for (let axis = 0; axis < 3; axis++) for (let i = 0; i < 4; i++) {
      const low = [...a], high = [...b];
      const t = mix(0.016, 0.035, weight), alpha = mix(0.5, 1, weight) * (photo ? 1 : shown);
      [(axis + 1) % 3, (axis + 2) % 3].forEach((k, bit) => {
        const at = i & (1 << bit) ? b[k] : a[k];
        low[k] = at - t; high[k] = at + t;
      });
      low[axis] -= t; high[axis] += t;
      for (const n of BAR) out.push(n & 1 ? high[0] : low[0], n & 2 ? high[1] : low[1], n & 4 ? high[2] : low[2], ...color, alpha);
    }
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.lineProgram);
    gl.uniformMatrix4fv(this.uniforms.get(this.lineProgram)!.vp, false, this.vp);
    gl.bindVertexArray(this.lines.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lines.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, out.length / 7);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  /** The scoreboard. Only touches the page when a number changes. */
  private writeTally(tally: [string, Tally[]] | null): void {
    const { tally: el } = this.o;
    el.classList.toggle('is-shown', !!tally);
    if (!tally) return;
    const next = JSON.stringify(tally);
    if (next === this.written) return;
    this.written = next;
    const [title, rows] = tally;
    const cell = (text: string, className = '') => Object.assign(document.createElement('span'), { textContent: text, className });
    el.replaceChildren(cell(title, 'tally__title'), ...rows.flatMap((r) => [cell(r.name, r.done ? 'is-done' : ''), cell(r.count, r.done ? 'is-done' : 'tally__count')]));
  }

  private placeTags(width: number, height: number): void {
    const project = (at: Vec3) => {
      const [x, y, , w] = transform(this.vp, at);
      const shown = w > 0 && Math.abs(x) < w * 1.1 && Math.abs(y) < w * 1.1;
      return shown ? { x: ((x / w) * 0.5 + 0.5) * width, y: (0.5 - (y / w) * 0.5) * height } : null;
    };
    const pin = (el: HTMLElement, spot: { x: number; y: number } | null) => {
      el.style.visibility = spot ? 'visible' : 'hidden';
      if (spot) el.style.transform = `translate(-50%, -100%) translate(${spot.x}px, ${spot.y}px)`;
    };

    // Lowest first; any that would cover one already placed is lifted above it.
    type Placed = { el: HTMLElement; spot: { x: number; y: number } | null };
    const spread = (list: Placed[], from = 0) => {
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      for (const { el, spot } of list.sort((a, b) => (b.spot?.y ?? 0) - (a.spot?.y ?? 0))) {
        if (spot) {
          const w = el.offsetWidth, h = el.offsetHeight;
          spot.y = Math.max(h + 6, spot.y);
          spot.x = Math.min(width - w / 2 - 6, Math.max(from + w / 2 + 6, spot.x));
          for (const p of placed) {
            if (Math.abs(p.x - spot.x) < (p.w + w) / 2 + 4 && spot.y > p.y - p.h - 4 && spot.y - h < p.y + 4) spot.y = p.y - p.h - 4;
          }
          placed.push({ ...spot, w, h });
        }
        pin(el, spot);
      }
    };
    spread(LANDMARKS.flatMap(({ slug, at }) => {
      const el = this.o.tags.get(slug);
      return el ? [{ el, spot: project(at) }] : [];
    }));

    const write = (el: HTMLElement, { text, tone = 'white' }: Line) => {
      if (el.textContent !== text) el.textContent = text;
      if (el.dataset.tone !== tone) el.dataset.tone = tone;
    };
    this.o.labels.forEach((el, i) => { if (this.signs[i]) write(el, this.signs[i].line); });
    spread(this.o.labels.map((el, i) => ({ el, spot: this.signs[i] ? project(this.signs[i].at) : null })), this.walking ? 0 : this.bookEnds);
    const { caption: box } = this.o;
    box.classList.toggle('is-shown', !!this.caption);
    if (this.caption) {
      const { lines, at } = this.caption;
      Array.from(box.children as HTMLCollectionOf<HTMLElement>).forEach((el, i) => write(el, lines[i] ?? { text: '' }));
      const spot = project(at), half = box.offsetWidth / 2 + 8;
      // Kept on screen and off the book.
      if (spot) spot.x = Math.max((this.walking ? 0 : this.bookEnds) + half, Math.min(width - half, spot.x));
      if (spot) spot.y = Math.max(box.offsetHeight + 8, spot.y);
      pin(box, spot);
    }
  }
}
