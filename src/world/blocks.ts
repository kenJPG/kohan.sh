import layers from './layers.json';

export const tile = (name: keyof typeof layers.blocks): number => layers.blocks[name];
export const TILE_COUNT = Object.keys(layers.blocks).length;
export const ENTITY_ROWS = layers.entities;
export const TILES_URL = `/textures/world.png?${layers.version}`;
export const MOBS_URL = `/textures/entities.png?${layers.version}`;

/** Axis-aligned box in sixteenths of a block, the unit Minecraft models use. */
export type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** One box of a block model. */
export interface Part {
  box: Box;
  /** Tile rows for [sides, top, bottom], where they differ from the block's. */
  tiles?: [number, number, number];
  /** Exact tile and corners for each face, in the order of FACES, with quarter turns. Null leaves a face out. */
  faces?: ([tile: number, u0: number, v0: number, u1: number, v1: number, turns?: number] | null)[];
  /** Leans about the middle of the block, in radians. */
  tilt?: number;
}

export interface BlockDef {
  name: string;
  /** Tile rows for [sides, top, bottom]. */
  tiles: [number, number, number];
  /** Front (+z), back (-z) and left (-x) faces, where they differ from the sides. */
  front?: number;
  back?: number;
  left?: number;
  shape: 'cube' | 'cross' | 'crop' | 'flat' | 'boxes' | 'fence' | 'water' | 'portal';
  parts?: Part[];
  /** Hides the faces of neighbours and blocks light. */
  opaque: boolean;
  /** Stops the player walking through it. */
  solid: boolean;
  /** What the player bumps into, where that is not simply the shape. */
  hit?: Box[];
}

export type Tile = keyof typeof layers.blocks;

const cube = (name: string, side: Tile, top: Tile = side, bottom: Tile = top, extra: Partial<BlockDef> = {}): BlockDef => ({
  name, tiles: [tile(side), tile(top), tile(bottom)], shape: 'cube', opaque: true, solid: true, ...extra,
});
const see = { opaque: false };
const plant = (name: string, look: Tile = name as Tile): BlockDef => cube(name, look, look, look, { shape: 'cross', opaque: false, solid: false });
const boxes = (name: string, tiles: [Tile, Tile, Tile], list: Box[]): BlockDef =>
  cube(name, tiles[0], tiles[1], tiles[2], { shape: 'boxes', parts: list.map((box) => ({ box })), opaque: false });

const OAK: [Tile, Tile, Tile] = ['oak_planks', 'oak_planks', 'oak_planks'];
const SPRUCE: [Tile, Tile, Tile] = ['spruce_planks', 'spruce_planks', 'spruce_planks'];
const LANTERN: Box[] = [[5, 0, 5, 11, 7, 11], [6, 7, 6, 10, 9, 10]];
/** The same shape turned a quarter, so what ran along x runs along z. */
const turned = (list: Box[]) => list.map(([x0, y0, z0, x1, y1, z1]): Box => [z0, y0, x0, z1, y1, x1]);
const GATE_SHUT: Box[] = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]];
const GATE_OPEN: Box[] = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [0, 6, 0, 2, 9, 7], [0, 12, 0, 2, 15, 7], [14, 6, 0, 16, 9, 7], [14, 12, 0, 16, 15, 7]];

/** Fences and shut gates are half a block taller than they look, so nobody hops over. */
const GATE_HIT: Box[] = [[0, 0, 7, 16, 24, 9]];

/** The way a flight of stairs climbs: n is -z, s is +z, e is +x, w is -x. */
export type Heading = 'n' | 's' | 'e' | 'w';
const HALF: Record<Heading, [x0: number, z0: number, x1: number, z1: number]> = { n: [0, 0, 16, 8], s: [0, 8, 16, 16], e: [8, 0, 16, 16], w: [0, 0, 8, 16] };
/** Every way round, the right way up and (`_top`) upside down. */
const stairs = (name: string, look: Tile): BlockDef[] => (Object.keys(HALF) as Heading[]).flatMap((way) => {
  const [x0, z0, x1, z1] = HALF[way], tiles: [Tile, Tile, Tile] = [look, look, look];
  return [
    boxes(`${name}_stairs_${way}`, tiles, [[0, 0, 0, 16, 8, 16], [x0, 8, z0, x1, 16, z1]]),
    boxes(`${name}_stairs_${way}_top`, tiles, [[0, 8, 0, 16, 16, 16], [x0, 0, z0, x1, 8, z1]]),
  ];
});

const COMPOST = [tile('composter_compost'), tile('composter_compost'), tile('composter_compost')] as [number, number, number];
const COMPOSTER_WALLS: Box[] = [[0, 0, 0, 2, 16, 16], [14, 0, 0, 16, 16, 16], [2, 0, 0, 14, 16, 2], [2, 0, 14, 14, 16, 16]];
const [LECTERN_BASE, LECTERN_FRONT, LECTERN_SIDES, LECTERN_TOP, LECTERN_UNDER] =
  (['lectern_base', 'lectern_front', 'lectern_sides', 'lectern_top', 'oak_planks'] as const).map(tile);

// Index in this list is the block id stored in the world. 0 is air.
const DEFS: (BlockDef | null)[] = [
  null,
  cube('grass', 'grass_block_side', 'grass_block_top', 'dirt'),
  cube('dirt', 'dirt'),
  cube('stone', 'stone'),
  cube('deepslate', 'deepslate'),
  cube('bedrock', 'bedrock'),
  cube('planks', 'oak_planks'),
  cube('spruce', 'spruce_planks'),
  cube('log', 'oak_log', 'oak_log_top'),
  cube('leaves', 'oak_leaves', 'oak_leaves', 'oak_leaves', see),
  cube('bricks', 'bricks'),
  cube('stone_bricks', 'stone_bricks'),
  cube('bookshelf', 'bookshelf', 'oak_planks'),
  cube('glass', 'glass', 'glass', 'glass', see),
  cube('white', 'white_concrete'),
  cube('light_gray', 'light_gray_concrete'),
  cube('gray', 'gray_concrete'),
  cube('lamp', 'redstone_lamp_on'),
  cube('coal_ore', 'coal_ore'),
  cube('gold_ore', 'gold_ore'),
  cube('redstone_ore', 'redstone_ore'),
  cube('diamond_ore', 'diamond_ore'),
  cube('command', 'command_block_side', 'command_block_side', 'command_block_side', { front: tile('command_block_front') }),
  cube('rail', 'rail', 'rail', 'rail', { shape: 'flat', opaque: false, solid: false }),
  plant('poppy'),
  plant('dandelion'),
  plant('tall_grass', 'grass'),
  boxes('cake', ['cake_side', 'cake_top', 'cake_bottom'], [[1, 0, 1, 15, 8, 15]]),
  { ...boxes('cake_bitten', ['cake_side', 'cake_top', 'cake_bottom'], [[5, 0, 1, 15, 8, 15]]), left: tile('cake_inner') },
  cube('fence', 'oak_planks', 'oak_planks', 'oak_planks', { shape: 'fence', opaque: false }),
  cube('red', 'red_concrete'),
  cube('hay', 'hay_block_side', 'hay_block_top'),
  // Faces the reader at -z, who looks down at the sloping top.
  cube('lectern', 'lectern_sides', 'lectern_top', 'lectern_base', {
    shape: 'boxes', opaque: false, hit: [[0, 0, 0, 16, 2, 16], [4, 2, 4, 12, 16, 12]],
    parts: [
      { box: [0, 0, 0, 16, 2, 16], faces: [[LECTERN_BASE, 0, 0, 16, 16, 2], [LECTERN_UNDER, 0, 0, 16, 16], [LECTERN_BASE, 0, 6, 16, 8], [LECTERN_BASE, 0, 14, 16, 16], [LECTERN_BASE, 0, 6, 16, 8], [LECTERN_BASE, 0, 6, 16, 8]] },
      { box: [4, 2, 4, 12, 15, 12], faces: [null, null, [LECTERN_FRONT, 8, 3, 16, 16], [LECTERN_FRONT, 0, 0, 8, 13], [LECTERN_SIDES, 2, 16, 15, 8, 1], [LECTERN_SIDES, 2, 8, 15, 16, 1]] },
      { box: [0.0125, 12, 3, 15.9875, 16, 16], tilt: -Math.PI / 8, faces: [[LECTERN_TOP, 0, 1, 16, 14, 2], [LECTERN_UNDER, 0, 0, 16, 13], [LECTERN_SIDES, 0, 4, 16, 8], [LECTERN_SIDES, 0, 0, 16, 4], [LECTERN_SIDES, 0, 4, 13, 8], [LECTERN_SIDES, 0, 4, 13, 8]] },
    ],
  }),
  cube('black', 'black_concrete'),
  cube('lamp_off', 'redstone_lamp'),
  cube('iron', 'iron_block'),
  cube('cobblestone', 'cobblestone'),
  cube('smooth_stone', 'smooth_stone'),
  cube('spruce_log', 'spruce_log', 'spruce_log_top'),
  // Trodden earth sits a pixel lower than grass.
  boxes('path', ['dirt_path_side', 'dirt_path_top', 'dirt'], [[0, 0, 0, 16, 15, 16]]),
  cube('obsidian', 'obsidian'),
  cube('note_block', 'note_block'),
  cube('observer', 'observer_side', 'observer_top', 'observer_top', { front: tile('observer_front') }),
  cube('slime', 'slime_block', 'slime_block', 'slime_block', see),
  cube('crafting_table', 'crafting_table_side', 'crafting_table_top', 'oak_planks', { back: tile('crafting_table_front'), left: tile('crafting_table_front') }),
  // Four thin walls and a floor, two thirds full.
  cube('composter', 'composter_side', 'composter_top', 'composter_bottom', {
    shape: 'boxes', opaque: false, hit: [[0, 0, 0, 16, 16, 16]],
    parts: [...COMPOSTER_WALLS.map((box): Part => ({ box })), { box: [2, 0, 2, 14, 11, 14], tiles: COMPOST }],
  }),
  cube('blast_furnace', 'blast_furnace_side', 'blast_furnace_top', 'blast_furnace_top', { front: tile('blast_furnace_front') }),
  cube('cartography_table', 'cartography_table_side3', 'cartography_table_top', 'dark_oak_planks', { front: tile('cartography_table_side1'), left: tile('cartography_table_side2') }),
  boxes('enchanting_table', ['enchanting_table_side', 'enchanting_table_top', 'enchanting_table_bottom'], [[0, 0, 0, 16, 12, 16]]),
  boxes('farmland', ['dirt', 'farmland_moist', 'dirt'], [[0, 0, 0, 16, 15, 16]]),
  cube('water', 'water_flow_0', 'water_still_0', 'water_still_0', { shape: 'water', opaque: false, solid: false }),
  cube('portal', 'nether_portal_0', 'nether_portal_0', 'nether_portal_0', { shape: 'portal', opaque: false, solid: false }),
  { ...boxes('gate_shut', OAK, GATE_SHUT), hit: GATE_HIT },
  { ...boxes('gate_open', OAK, GATE_OPEN), solid: false },
  plant('cornflower'),
  plant('oxeye_daisy'),
  plant('azure_bluet'),
  ...([0, 1, 2, 3, 4, 5, 6, 7] as const).map((i) => cube(`wheat_${i}`, `wheat_stage${i}`, `wheat_stage${i}`, `wheat_stage${i}`, { shape: 'crop', opaque: false, solid: false })),
  // Bridge and dinner.
  cube('spruce_fence', 'spruce_planks', 'spruce_planks', 'spruce_planks', { shape: 'fence', opaque: false }),
  { ...boxes('spruce_gate_shut', SPRUCE, turned(GATE_SHUT)), hit: turned(GATE_HIT) },
  { ...boxes('spruce_gate_open', SPRUCE, turned(GATE_OPEN)), solid: false },
  boxes('spruce_slab', SPRUCE, [[0, 0, 0, 16, 8, 16]]),
  boxes('spruce_slab_top', SPRUCE, [[0, 8, 0, 16, 16, 16]]),
  boxes('lantern', ['lantern_side', 'lantern_top', 'lantern_top'], LANTERN),
  cube('jukebox', 'jukebox_side', 'jukebox_top', 'jukebox_side'),
  // An observer turned to face away, so its back lights up at whoever is reading.
  cube('camera', 'observer_side', 'observer_top', 'observer_top', { front: tile('observer_back'), back: tile('observer_front') }),
  cube('camera_on', 'observer_side', 'observer_top', 'observer_top', { front: tile('observer_back_on'), back: tile('observer_front') }),
  // Bifrost's film set, one scene after another.
  cube('sand', 'sand'),
  cube('sandstone', 'sandstone', 'sand'),
  boxes('cactus', ['cactus_side', 'cactus_top', 'cactus_top'], [[1, 0, 1, 15, 16, 15]]),
  plant('dead_bush'),
  cube('snow', 'snow'),
  cube('ice', 'packed_ice'),
  cube('spruce_leaves', 'spruce_leaves', 'spruce_leaves', 'spruce_leaves', see),
  cube('netherrack', 'netherrack'),
  cube('nylium', 'crimson_nylium_side', 'crimson_nylium', 'netherrack'),
  cube('crimson_stem', 'crimson_stem'),
  cube('wart', 'nether_wart_block'),
  cube('shroomlight', 'shroomlight'),
  plant('crimson_roots'),
  cube('end_stone', 'end_stone'),
  cube('purpur', 'purpur_block'),
  cube('purpur_pillar', 'purpur_pillar', 'purpur_block'),
  cube('mycelium', 'mycelium_side', 'mycelium_top', 'dirt'),
  cube('mushroom_cap', 'red_mushroom_block'),
  cube('mushroom_stem', 'mushroom_stem'),
  plant('red_mushroom'),
  ...stairs('brick', 'bricks'),
  ...stairs('stone_brick', 'stone_bricks'),
  ...stairs('oak', 'oak_planks'),
  ...stairs('spruce', 'spruce_planks'),
  // The jet.
  cube('quartz', 'quartz_block_bottom'),
  ...stairs('quartz', 'quartz_block_bottom'),
  boxes('quartz_slab', ['quartz_block_bottom', 'quartz_block_bottom', 'quartz_block_bottom'], [[0, 0, 0, 16, 8, 16]]),
];

export const BLOCKS = DEFS;
export const AIR = 0;
const IDS = new Map(DEFS.map((d, i) => [d?.name ?? 'air', i]));
export const id = (name: string): number => {
  const found = IDS.get(name);
  if (found === undefined) throw new Error(`unknown block ${name}`);
  return found;
};
export const RAIL = id('rail');
export const WATER = id('water');
