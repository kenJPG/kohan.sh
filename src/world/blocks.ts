import layers from './layers.json';

export const tile = (name: keyof typeof layers.blocks): number => layers.blocks[name];
export const TILE_COUNT = Object.keys(layers.blocks).length;
export const ENTITY_ROWS = layers.entities;

/** Axis-aligned box in sixteenths of a block, the unit Minecraft models use. */
export type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

export interface BlockDef {
  name: string;
  /** Tile rows for [sides, top, bottom]. */
  tiles: [number, number, number];
  /** Front (+z) and back (-z) faces, where they differ from the sides. */
  front?: number;
  back?: number;
  shape: 'cube' | 'cross' | 'crop' | 'flat' | 'boxes' | 'water' | 'portal';
  boxes?: Box[];
  /** Hides the faces of neighbours and blocks light. */
  opaque: boolean;
  /** Stops the player walking through it. */
  solid: boolean;
  /** How much of its height the player stands on. */
  tall?: number;
}

export type Tile = keyof typeof layers.blocks;

const cube = (name: string, side: Tile, top: Tile = side, bottom: Tile = top, extra: Partial<BlockDef> = {}): BlockDef => ({
  name, tiles: [tile(side), tile(top), tile(bottom)], shape: 'cube', opaque: true, solid: true, ...extra,
});
const see = { opaque: false };
const plant = (name: string, look: Tile = name as Tile): BlockDef => cube(name, look, look, look, { shape: 'cross', opaque: false, solid: false });
const boxes = (name: string, tiles: [Tile, Tile, Tile], list: Box[]): BlockDef =>
  cube(name, tiles[0], tiles[1], tiles[2], { shape: 'boxes', boxes: list, opaque: false });

const FENCE_POST: Box = [6, 0, 6, 10, 16, 10];
const RAILS_Z: Box[] = [[7, 6, 0, 9, 9, 16], [7, 12, 0, 9, 15, 16]];
const OAK: [Tile, Tile, Tile] = ['oak_planks', 'oak_planks', 'oak_planks'];
const SPRUCE: [Tile, Tile, Tile] = ['spruce_planks', 'spruce_planks', 'spruce_planks'];
const LANTERN: Box[] = [[5, 0, 5, 11, 7, 11], [6, 7, 6, 10, 9, 10]];
/** The same shape turned a quarter, so what ran along x runs along z. */
const turned = (list: Box[]) => list.map(([x0, y0, z0, x1, y1, z1]): Box => [z0, y0, x0, z1, y1, x1]);
const GATE_SHUT: Box[] = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]];
const GATE_OPEN: Box[] = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [0, 6, 0, 2, 9, 7], [0, 12, 0, 2, 15, 7], [14, 6, 0, 16, 9, 7], [14, 12, 0, 16, 15, 7]];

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
  boxes('fence_x', OAK, [FENCE_POST, [0, 6, 7, 16, 9, 9], [0, 12, 7, 16, 15, 9]]),
  boxes('fence_z', OAK, [FENCE_POST, ...RAILS_Z]),
  boxes('table', SPRUCE, [[0, 12, 0, 16, 16, 16], [6, 0, 6, 10, 12, 10]]),
  cube('red', 'red_concrete'),
  cube('hay', 'hay_block_side', 'hay_block_top'),
  boxes('lectern', ['lectern_sides', 'lectern_top', 'lectern_base'], [[0, 0, 0, 16, 2, 16], [4, 2, 4, 12, 14, 12], [0, 13, 2, 16, 16, 14]]),
  cube('black', 'black_concrete'),
  cube('lamp_off', 'redstone_lamp'),
  cube('iron', 'iron_block'),
  cube('cobblestone', 'cobblestone'),
  cube('smooth_stone', 'smooth_stone'),
  cube('spruce_log', 'spruce_log', 'spruce_log_top'),
  cube('path', 'dirt_path_side', 'dirt_path_top', 'dirt'),
  cube('obsidian', 'obsidian'),
  cube('note_block', 'note_block'),
  cube('observer', 'observer_side', 'observer_top', 'observer_top', { front: tile('observer_front') }),
  cube('slime', 'slime_block', 'slime_block', 'slime_block', see),
  cube('crafting_table', 'crafting_table_side', 'crafting_table_top', 'oak_planks', { front: tile('crafting_table_front') }),
  cube('composter', 'composter_side', 'composter_top', 'composter_bottom', see),
  cube('blast_furnace', 'blast_furnace_side', 'blast_furnace_top', 'blast_furnace_top', { front: tile('blast_furnace_front') }),
  cube('cartography_table', 'cartography_table_side3', 'cartography_table_top', 'cartography_table_side3', { front: tile('cartography_table_side1') }),
  boxes('enchanting_table', ['enchanting_table_side', 'enchanting_table_top', 'enchanting_table_bottom'], [[0, 0, 0, 16, 12, 16]]),
  boxes('farmland', ['dirt', 'farmland_moist', 'dirt'], [[0, 0, 0, 16, 15, 16]]),
  cube('water', 'water_flow_0', 'water_still_0', 'water_still_0', { shape: 'water', opaque: false, solid: false }),
  cube('portal', 'nether_portal_0', 'nether_portal_0', 'nether_portal_0', { shape: 'portal', opaque: false, solid: false }),
  boxes('gate_shut', OAK, GATE_SHUT),
  { ...boxes('gate_open', OAK, GATE_OPEN), solid: false },
  plant('cornflower'),
  plant('oxeye_daisy'),
  plant('azure_bluet'),
  ...([0, 1, 2, 3, 4, 5, 6, 7] as const).map((i) => cube(`wheat_${i}`, `wheat_stage${i}`, `wheat_stage${i}`, `wheat_stage${i}`, { shape: 'crop', opaque: false, solid: false })),
  // Bridge and dinner.
  boxes('spruce_post', SPRUCE, [FENCE_POST]),
  boxes('spruce_rail_z', SPRUCE, [FENCE_POST, ...RAILS_Z]),
  boxes('spruce_gate_shut', SPRUCE, turned(GATE_SHUT)),
  { ...boxes('spruce_gate_open', SPRUCE, turned(GATE_OPEN)), solid: false },
  { ...boxes('oak_slab', OAK, [[0, 0, 0, 16, 8, 16]]), tall: 0.5 },
  { ...boxes('spruce_slab', SPRUCE, [[0, 0, 0, 16, 8, 16]]), tall: 0.5 },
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
