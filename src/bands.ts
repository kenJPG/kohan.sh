import { tile } from './world/blocks';
import { noise } from './world/grid';

// The seams of rock on the page: the ground the island floats above, and its
// ragged underside, over the sea. Each is drawn at 16 pixels to a block and scaled up by CSS.

type TileName = Parameters<typeof tile>[0];
type Cell = TileName | null;

const SEAMS: Record<string, { rows: number; pick: (row: number, n: number, x: number) => Cell }> = {
  // Grass, then dirt breaking up into stone, then loose blocks trailing off.
  surface: {
    rows: 5,
    pick: (row, n) =>
      row === 0 ? 'grass_block_side'
      : row === 1 ? 'dirt'
      : row === 2 ? (n < 0.55 ? 'dirt' : 'stone')
      : row === 3 ? (n < 0.12 ? null : n < 0.2 ? 'coal_ore' : n < 0.26 ? 'gold_ore' : n < 0.62 ? 'stone' : 'deepslate')
      : n < 0.62 ? null : 'deepslate',
  },
  // Uneven columns hanging over the water.
  under: {
    rows: 6,
    pick: (row, n, x) => {
      const deep = 2 + Math.floor(noise(x, 3, 5) * 1.6 + noise(x >> 1, 9, 5) * 2.6);
      return row > deep ? null : n < 0.04 ? 'coal_ore' : n < 0.06 ? 'redstone_ore' : n < 0.2 ? 'stone' : 'deepslate';
    },
  },
};
/** The one diamond in each seam, for whoever looks closely. */
const DIAMOND: Record<string, [row: number, tile: TileName]> = { surface: [3, 'diamond_ore'], under: [1, 'deepslate_diamond_ore'] };

export function createBand(canvas: HTMLCanvasElement, atlas: HTMLImageElement): void {
  const kind = canvas.dataset.band!;
  const { rows, pick } = SEAMS[kind];
  const ctx = canvas.getContext('2d')!;
  const stage = canvas.parentElement!;
  let drawn = 0;

  function paint(x: number, y: number): void {
    const [row, diamond] = DIAMOND[kind];
    const name = y === row && x === 4 ? diamond : pick(y, noise(x, y, rows * 7), x);
    if (!name) return;
    ctx.drawImage(atlas, 0, tile(name) * 16, 16, 16, x * 16, y * 16, 16, 16);
    // Daylight runs out on the way down, and never reaches the underside.
    ctx.fillStyle = `rgb(10 10 16 / ${kind === 'surface' ? y * 0.13 : 0.42})`;
    ctx.fillRect(x * 16, y * 16, 16, 16);
  }

  function layout(): void {
    const size = parseFloat(getComputedStyle(canvas).getPropertyValue('--tile'));
    const cols = Math.ceil(stage.clientWidth / size);
    canvas.style.width = `${cols * size}px`;
    canvas.style.height = `${rows * size}px`;
    if (cols === drawn) return;
    drawn = cols;
    canvas.width = cols * 16;
    canvas.height = rows * 16;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) paint(x, y);
  }

  new ResizeObserver(layout).observe(stage);
  layout();
}
