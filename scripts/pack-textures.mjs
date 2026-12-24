// Packs textures/ into the two files the browser loads:
//   public/textures/world.png     every 16x16 tile, stacked in one column
//   public/textures/entities.png  mob sheets, stacked in one column 128 wide
//   public/textures/book*.png     the written book's page, cut to stretch, and its arrows
//   public/textures/sign*.png     the front of an oak sign, and its post
//   scripts/loading/bar_*.png     the experience bar, for the loading screen
//   public/textures/hi_grass.png  the grass block "Hi" is cut from
// and writes src/world/layers.json, the name -> row lookup and a version.
//
// Run by hand after adding a texture (`pnpm textures`). The output is committed
// so the Cloudflare build never needs sharp for it.
import { createHash } from "crypto";
import { readdirSync, readFileSync, writeFileSync, copyFileSync } from "fs";
import { join, resolve, basename } from "path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "..");
const TILE = 16;
const SHEET = 64;
/** The iron golem is painted on a sheet twice the usual size. */
const WIDE = 128;

// Vanilla ships these in greyscale and colours them in code. Plains values.
const TINT = {
  grass_block_top: "#91bd59", grass: "#91bd59", oak_leaves: "#6da536", spruce_leaves: "#619961",
  water_still: "#4a86ee", water_flow: "#4a86ee",
};
// Particles the game recolours as it spawns them.
const VARIANTS = {
  note: { note_lime: "#77e000", note_sky: "#1fb4ff", note_orange: "#ff8a00", note_pink: "#ff4fa8" },
  generic_5: { portal_mote: "#a645f0" },
  spark_3: { spark_red: "#ff5a4d", spark_gold: "#ffc933", spark_blue: "#59a8ff", spark_lime: "#7fe04a" },
};
// Vertical strips that play in the world. Every second frame is plenty.
const ANIMATED = ["water_still", "water_flow", "nether_portal"];
const FRAMES = 16;

const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
const cut = (file, top = 0, size = TILE) =>
  sharp(file).ensureAlpha().extract({ left: 0, top, width: size, height: size }).png().toBuffer();
const tinted = async (tile, colour) =>
  sharp(tile)
    .composite([{ input: { create: { width: TILE, height: TILE, channels: 4, background: colour } }, blend: "multiply" },
                { input: tile, blend: "dest-in" }])
    .png().toBuffer();

/** Stacks [name, image, rows = 1] and returns the row each one starts on. */
async function save(layers, size, width, out) {
  const rows = {};
  let next = 0;
  for (const [name, , tall = 1] of layers) { rows[name] = next; next += tall; }
  await sharp({ create: { width, height: size * next, channels: 4, background: "#0000" } })
    .composite(layers.map(([name, input]) => ({ input, left: 0, top: rows[name] * size })))
    .png({ compressionLevel: 9 }).toFile(out);
  return rows;
}
const sheet = (size) => sharp({ create: { width: size, height: size, channels: 4, background: "#0000" } });

// ── Tiles ─────────────────────────────────────────────────────────────────
const tiles = [];
/** The lantern's texture is a little unfolded box. Moves each face to where the block model looks for it. */
async function lantern(path) {
  const face = (left, top, width, height) => sharp(path).ensureAlpha().extract({ left, top, width, height }).png().toBuffer();
  const lay = async (...parts) => sheet(TILE).composite(await Promise.all(parts.map(async ([from, left, top]) => ({ input: await face(...from), left, top })))).png().toBuffer();
  tiles.push(["lantern_side", await lay([[0, 2, 6, 7], 5, 9], [[1, 0, 4, 2], 6, 7])], ["lantern_top", await lay([[0, 9, 6, 6], 5, 5])]);
}
for (const file of pngs(join(ROOT, "textures/blocks"))) {
  const name = basename(file, ".png");
  const path = join(ROOT, "textures/blocks", file);
  if (name === "lantern") { await lantern(path); continue; }
  const paint = (tile) => (TINT[name] ? tinted(tile, TINT[name]) : tile);
  if (!ANIMATED.includes(name)) { tiles.push([name, await paint(await cut(path))]); continue; }
  const { width, height } = await sharp(path).metadata();
  const step = height / width / FRAMES;
  for (let i = 0; i < FRAMES; i++) tiles.push([`${name}_${i}`, await paint(await cut(path, i * step * width))]);
}
for (const file of pngs(join(ROOT, "textures/sprites"))) {
  tiles.push([`item_${basename(file, ".png")}`, await cut(join(ROOT, "textures/sprites", file))]);
}
for (const file of pngs(join(ROOT, "textures/particles"))) {
  const name = basename(file, ".png");
  const tile = await sharp(join(ROOT, "textures/particles", file)).ensureAlpha().resize(TILE, TILE, { kernel: "nearest" }).png().toBuffer();
  tiles.push([name, tile]);
  for (const [variant, colour] of Object.entries(VARIANTS[name] ?? {})) tiles.push([variant, await tinted(tile, colour)]);
}

// ── Mobs ──────────────────────────────────────────────────────────────────
const blank = sheet(SHEET);
const sheets = [];
for (const file of pngs(join(ROOT, "textures/entity"))) {
  const path = join(ROOT, "textures/entity", file);
  if ((await sharp(path).metadata()).width === WIDE) { sheets.push([basename(file, ".png"), await sharp(path).ensureAlpha().png().toBuffer(), WIDE / SHEET]); continue; }
  sheets.push([basename(file, ".png"), await blank.clone().composite([{ input: path, left: 0, top: 0 }]).png().toBuffer()]);
}
// The game layers a villager as skin, then biome clothes, then the job's outfit.
const villager = (layer) => join(ROOT, "textures/entity/villager", `${layer}.png`);
for (const job of ["none", "farmer", "librarian", "armorer", "cartographer"]) {
  const layers = ["base", "plains", ...(job === "none" ? [] : [job])].map((l) => ({ input: villager(l) }));
  sheets.push([`villager_${job}`, await blank.clone().composite(layers).png().toBuffer()]);
}

const pub = join(ROOT, "public/textures");
const blocks = await save(tiles, TILE, TILE, join(pub, "world.png"));
const entities = await save(sheets, SHEET, WIDE, join(pub, "entities.png"));
for (const f of pngs(join(ROOT, "textures/items"))) copyFileSync(join(ROOT, "textures/items", f), join(pub, `item_${f}`));

// ── The book ──────────────────────────────────────────────────────────────
// The page is 146 by 180 with twelve stitches down its spine. Keeping the four
// corners, one stitch and a strip of paper lets CSS build a page of any size.
const book = join(ROOT, "textures/gui/book.png");
const EDGE = { left: 14, right: 14, top: 14, bottom: 21, strip: 12 };
const PAGE = { left: 20, top: 1, width: 146, height: 180 };
const columns = [[0, EDGE.left], [70, EDGE.strip], [PAGE.width - EDGE.right, EDGE.right]];
const rows = [[0, EDGE.top], [62, EDGE.strip], [PAGE.height - EDGE.bottom, EDGE.bottom]];
const pieces = [];
let y = 0;
for (const [top, height] of rows) {
  let x = 0;
  for (const [left, width] of columns) {
    // The middle is left clear: CSS paints the paper, which has no grain worth repeating.
    if (left !== 70 || top !== 62) pieces.push({ input: await sharp(book).extract({ left: PAGE.left + left, top: PAGE.top + top, width, height }).png().toBuffer(), left: x, top: y });
    x += width;
  }
  y += height;
}
await sharp({ create: { width: EDGE.left + EDGE.strip + EDGE.right, height: EDGE.top + EDGE.strip + EDGE.bottom, channels: 4, background: "#0000" } })
  .composite(pieces).png({ compressionLevel: 9 }).toFile(join(pub, "book.png"));
for (const [name, left, top] of [["next", 26, 194], ["back", 26, 207], ["back_idle", 3, 207]]) {
  const { data, info } = await sharp(book).ensureAlpha().extract({ left, top, width: 18, height: 10 }).raw().toBuffer({ resolveWithObject: true });
  // The game draws the idle one almost paper-coloured. A darker outline, so it can be found.
  if (name === "back_idle") for (let i = 0; i < data.length; i += 4) {
    const ink = { 225: [136, 111, 81], 197: [110, 87, 60] }[data[i]];
    if (data[i + 3] && ink) data.set(ink, i);
  }
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(join(pub, `book_${name}.png`));
}

// ── The sign that points down the page ────────────────────────────────────
const sign = join(ROOT, "textures/gui/oak_sign.png");
await sharp(sign).extract({ left: 2, top: 2, width: 24, height: 12 }).png({ compressionLevel: 9 }).toFile(join(pub, "sign.png"));
await sharp(sign).extract({ left: 2, top: 16, width: 2, height: 14 }).png({ compressionLevel: 9 }).toFile(join(pub, "sign_post.png"));

// ── The experience bar, for the loading screen ────────────────────────────
for (const [name, top] of [["bar_empty", 64], ["bar_full", 69]]) {
  await sharp(join(ROOT, "textures/gui/icons.png")).extract({ left: 0, top, width: 182, height: 5 }).png({ compressionLevel: 9, palette: true }).toFile(join(ROOT, "scripts/loading", `${name}.png`));
}

// ── "Hi" ──────────────────────────────────────────────────────────────────
// In Jersey 15 the word is 15 pixels square, so a 16x16 block fits it one to one.
// Grass grows on everything open to the sky: the tops of the H, its crossbar, and
// both halves of the i. The colours are the grass block's own.
const HI = [...Array(6).fill("###....###..###"), "##########..###", "##########..###", "##########..###", ...Array(6).fill("###....###..###")];
HI[3] = HI[4] = "###....###.....";
const block = async (name) => sharp(join(ROOT, "textures/blocks", `${name}.png`)).ensureAlpha().raw().toBuffer();
const [turf, soil] = [await block("grass_block_side"), await block("dirt")];
const hi = Buffer.from(soil);
const isTurf = (x, y) => { const at = (y * TILE + x) * 4; return turf[at + 1] > turf[at] + 15; };
for (let x = 0; x < HI[0].length; x++) {
  for (let y = 0; y < HI.length; y++) {
    if (HI[y][x] !== "#" || HI[y - 1]?.[x] === "#") continue;
    let tall = 1;
    while (HI[y + tall]?.[x] === "#") tall++;
    // Always leave some earth showing under the turf.
    for (let i = 0; i < Math.min(4, tall - 1) && isTurf(x, i); i++) turf.copy(hi, ((y + i) * TILE + x) * 4, (i * TILE + x) * 4, (i * TILE + x + 1) * 4);
  }
}
await sharp(hi, { raw: { width: TILE, height: TILE, channels: 4 } }).png({ compressionLevel: 9 }).toFile(join(pub, "hi_grass.png"));

// In the address of both files, so that nobody reads new rows off an old picture in their cache.
const version = createHash("sha256").update(readFileSync(join(pub, "world.png"))).update(readFileSync(join(pub, "entities.png"))).digest("hex").slice(0, 8);
writeFileSync(join(ROOT, "src/world/layers.json"), JSON.stringify({ version, blocks, entities }, null, 2) + "\n");
console.log(`Packed ${tiles.length} tiles, ${sheets.length} mobs`);
