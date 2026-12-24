import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "fs";
import { resolve, join, basename } from "path";

const ROOT = resolve(import.meta.dirname, "..");
const CONTENT_PATH = join(ROOT, "content.json");
const PUBLIC_DIR = join(ROOT, "public");
const OUT_PATH = join(ROOT, "index.html");

const content = JSON.parse(readFileSync(CONTENT_PATH, "utf-8"));
const atlas = JSON.parse(readFileSync(resolve(import.meta.dirname, "../src/world/layers.json"), "utf-8")).version;

function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Copy as it should be set: curly quotes, and no line break inside "8th of". */
function prose(str) {
  return esc(String(str ?? "").replace(/(\w)'(\w)/g, "$1’$2").replace(/"([^"]*)"/g, "“$1”"))
    .replace(/(\d) \/ (\d)/g, "$1&nbsp;/&nbsp;$2")
    .replace(/(SGD|GPA|about) (\d)/g, "$1&nbsp;$2")
    .replace(/(^| )(\w+(?:-\w+){2,})(?= |$)/g, '$1<span class="whole">$2</span>');
}

function linkify(str) {
  if (str == null) return "";
  return prose(str).replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" rel="noreferrer">$1</a>'
  );
}

function range(str) {
  return `<span class="range">${esc(str).replace(/\s*-\s*/g, " to ")}</span>`;
}

// ── Block textures ────────────────────────────────────────────────────────
// Real Minecraft assets, committed under public/textures/ rather than
// generated: mirrored from InventivetalentDev/minecraft-assets (1.20.1).
// They are Mojang's textures, used here as fan art.
//
// The directory is the source of truth - drop a 16x16 png in and it joins the
// end of the rotation, no code change. destroy_stage_N are the game's own break overlay
// frames, so the fracture is the real animation rather than an imitation.

const TEXTURE_DIR = join(PUBLIC_DIR, "textures");
// Break the greeting and you dig: turf, earth, stone, diamonds. Then you build.
const DIG = ["hi_grass", "dirt", "stone", "cobblestone", "diamond_ore", "oak_planks", "bricks"];
const depth = (file) => (DIG.indexOf(basename(file, ".png")) + 1) || DIG.length + 1;

function readTextures() {
  if (!existsSync(TEXTURE_DIR)) return { names: [], cracks: [] };

  // These belong to the island and the book, not the greeting.
  const files = readdirSync(TEXTURE_DIR).filter(
    (f) => f.endsWith(".png") && !/^(world|entities|item_.*|book.*|sign.*)\.png$/.test(f)
  );

  const names = files
    .filter((f) => !f.startsWith("destroy_stage_"))
    .sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))
    .map((f) => `/textures/${f}`);

  const cracks = files
    .filter((f) => f.startsWith("destroy_stage_"))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
    .map((f) => `/textures/${f}`);

  console.log(`  ✓ Textures: ${names.length} blocks, ${cracks.length} break frames`);
  return { names, cracks };
}

const textures = readTextures();

/**
 * Renders the greeting, turning a [bracketed] run into the block. Only that
 * run gets a texture - "Hi" is near enough to square that one 16x16 tile maps
 * onto it as a single block, which is the whole idea; stretching one tile
 * across "Hi! I'm Kenneth" would just smear it.
 */
function renderGreeting(text) {
  const match = String(text ?? "").match(/^(.*?)\[([^\]]+)\](.*)$/);
  if (!match || textures.names.length === 0) {
    return prose(String(text ?? "").replace(/[[\]]/g, ""));
  }

  const [, before, word, after] = match;

  // The first texture is inlined as a data URI rather than referenced by path.
  // It is painted the instant the element is styled, and `url()` inside a CSS
  // custom property is invisible to the preload scanner - so a path would not
  // even start downloading until styles are computed, by which point
  // `color: transparent` has already applied and the word has gone blank.
  // Inlining removes the request entirely. It costs ~350 bytes; the visible
  // flash of missing text is worth more than that.
  const first = join(TEXTURE_DIR, basename(textures.names[0]));
  const inlined = `data:image/png;base64,${readFileSync(first).toString("base64")}`;

  return (
    prose(before) +
    `<span class="brk" data-textures="${esc(textures.names.join(","))}"` +
    ` data-cracks="${esc(textures.cracks.join(","))}"` +
    ` style="--tex: url('${inlined}')">${esc(word)}</span>` +
    prose(after)
  );
}

const external = (url, label) => (url ? `<a href="${esc(url)}" rel="noreferrer">${esc(label)}</a>` : esc(label));

// ── Stories ───────────────────────────────────────────────────────────────
// Each slug names a camera position in src/world/island.ts. The panel here is
// the words; the picture beside it is the island itself.

function renderChart({ title, aim, source, unit, max, bars }) {
  return `<figure class="chart">
          <figcaption><span>${prose(title)}${aim ? `<span class="chart__aim">, ${prose(aim)}</span>` : ""}</span>${source ? `<span class="chart__source">${prose(source)}</span>` : ""}</figcaption>
          <dl>
            ${bars.map(([label, value], i) => `<div class="chart__row${i ? "" : " chart__row--own"}"><dt>${prose(label)}</dt><dd>${value}${unit}</dd><span class="chart__bar" style="--size: ${((value / max) * 100).toFixed(1)}%"></span></div>`).join("\n            ")}
          </dl>
        </figure>`;
}

const pageCount = content.stories.length;

/** One leaf of the book. Only the first paragraph has room on a phone, so it has to stand alone;
    `brief` is a line in place of the rest, under the chart if there is one. */
function renderStory(s, i) {
  const [width, height] = s.logoSize ?? [48, 48];
  const brief = s.brief ? `<p class="leaf__text leaf__text--brief">${linkify(s.brief)}</p>` : "";
  return `<article class="leaf${i ? "" : " is-open"}" data-scene="${esc(s.slug)}" data-tag-name="${esc(s.tag)}" aria-label="${esc(s.org)}">
            <header class="org">
              <img class="org__logo${s.pixel ? " org__logo--pixel" : ""}${s.logoSize ? " org__logo--wide" : ""}" src="${esc(s.logo)}" alt="" width="${width}" height="${height}">
              <p class="org__name">${external(s.url, s.org)}</p>
              <p class="org__role">${s.role ? `${prose(s.role)}, ` : ""}${range(s.date)}</p>
            </header>
            <h2 class="leaf__title">${prose(s.headline)}</h2>
            ${s.body.map((p, k) => `<p class="leaf__text${k ? " leaf__text--more" : ""}">${linkify(p)}</p>`).join("\n            ")}
            ${s.chart ? "" : brief}
            ${s.facts ? `<dl class="facts">${s.facts.map(([k, v, tone]) => `<dt>${prose(k)}</dt><dd${tone ? ` class="facts__${tone}"` : ""}>${linkify(v)}</dd>`).join("")}</dl>` : ""}
            ${s.chart ? renderChart(s.chart) + brief : ""}
            ${s.chat ? `<p class="chat"><span>&lt;${esc(s.chat[0])}&gt;</span> ${esc(s.chat[1])}</p>` : ""}
          </article>`;
}

const renderRow = (r) => `<li class="row">
            <h3 class="row__title">${external(r.url, r.title)}</h3>
            <p class="row__detail">${prose(r.detail)}</p>
            ${r.date ? `<p class="row__date">${range(r.date)}</p>` : ""}
          </li>`;

const renderSchool = (s) => `<article class="school">
          <img class="school__logo" src="${esc(s.logo)}" alt="" width="64" height="64">
          <h3 class="school__name">${prose(s.title)}</h3>
          <p class="school__degree">${prose(s.degree)}, ${range(s.date)}</p>
          <p class="school__score"><strong>${esc(s.score[0])}</strong> ${prose(s.score[1])}</p>
          <ul class="awards">
            ${s.awards.map((a) => `<li><img src="/textures/item_${esc(a.icon)}.png" alt="" width="16" height="16"><p><strong>${prose(a.title)}</strong>${a.detail ? `<br>${prose(a.detail)}` : ""}</p></li>`).join("\n            ")}
          </ul>
        </article>`;

const renderGroup = ({ title, rows }) => `<section class="group">
        <h2 class="group__title">${esc(title)}</h2>
        <ul>
          ${rows.map(renderRow).join("\n          ")}
        </ul>
      </section>`;

const LINK_NAMES = { github: "GitHub", linkedin: "LinkedIn", huggingface: "Hugging Face" };
const renderLinks = (links = {}) =>
  Object.entries(links).map(([name, url]) => external(url, LINK_NAMES[name] ?? name)).join("\n          ");

function renderPhoto(photo) {
  if (!photo?.src) return "";
  return `<div class="painting"><img src="/portraits/${esc(basename(photo.src))}" alt="${esc(photo.alt ?? content.name)}" width="480" height="600" loading="lazy"></div>`;
}

// ── Loading screen ────────────────────────────────────────────────────────
// Everything it needs is written into the page, so it shows as soon as the page does.
const LOADING_DIR = join(import.meta.dirname, "loading");
const inlined = (file, type) => `data:${type};base64,${readFileSync(join(LOADING_DIR, file)).toString("base64")}`;
const strip = (code) => code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").replace(/^\s+/gm, "");
const loadingStyle = strip(readFileSync(join(LOADING_DIR, "loading.css"), "utf-8"))
  .replace("LETTERS", inlined("letters.woff2", "font/woff2"))
  .replace("EMPTY", inlined("bar_empty.png", "image/png"))
  .replace("FULL", inlined("bar_full.png", "image/png"));
const loadingScript = strip(readFileSync(join(LOADING_DIR, "loading.js"), "utf-8"));

const tags = content.stories
  .map((e) => `<a class="nametag" tabindex="-1" href="#${esc(e.slug)}" data-tag="${esc(e.slug)}">${esc(e.tag)}</a>`)
  .join("\n        ");

const resume = content.resume;
const role = content.role ?? "";
const description = content.description;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="description" content="${esc(description)}">
  <title>${esc(content.name)}, ${esc(role)}</title>
  <link rel="canonical" href="https://kohan.sh/">
  <!-- Favicons are pre-upscaled with nearest-neighbour: browsers ignore
       image-rendering on tab icons, so a bare 16x16 gets smoothed into mush on
       a hidpi display. 16 covers 1x, 32 covers 2x, 180 is the iOS home screen
       (flattened, because iOS composites transparency onto black). -->
  <link rel="icon" type="image/png" sizes="16x16" href="/command-block.png">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta name="theme-color" content="#548ee5">
  <meta property="og:title" content="${esc(content.name)}, ${esc(role)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://kohan.sh/">
  <meta property="og:image" content="https://kohan.sh/og.png">
  <meta name="twitter:card" content="summary_large_image">
  <style>${loadingStyle}</style>
  <link rel="stylesheet" href="/src/style.css">
  <link rel="preload" href="/fonts/jersey-15.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/schibsted-grotesk.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/textures/world.png?${atlas}" as="image">
  <link rel="preload" href="/textures/entities.png?${atlas}" as="image">
  <noscript><link rel="stylesheet" href="/noscript.css"></noscript>
</head>
<body>
  <div class="loading" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100">
    <p>Building terrain</p>
    <p class="loading__level">0%</p>
    <div class="loading__bar"><i></i></div>
  </div>
  <script>${loadingScript}</script>
  <a class="skip" href="#work">Skip to work</a>
  <main class="journey" id="top">
    <div class="track">
      <header class="hero">
        <nav class="menu" aria-label="Sections">
          <a href="#work">Work</a>
          <a href="#school">School</a>
          <a href="#contact">Contact</a>
        </nav>
        <div class="hero__text">
          <div class="hero__title">
            <h1 class="hero__name">${renderGreeting(content.greeting ?? content.name)}</h1>
          </div>
          <p class="hero__role">${esc(role)}</p>
          <p class="hero__opener">${prose(content.opener)} <b>${esc(content.available)}</b></p>
          <div class="hero__actions">
            <a class="button" href="${esc(resume.href)}" target="_blank" rel="noreferrer">${esc(resume.label)}</a>
            <a class="button button--quiet" href="mailto:${esc(content.email)}">Email me</a>
          </div>
          <p class="hero__links">
          ${renderLinks(content.links)}
          </p>
        </div>
        <a class="cue" href="#${esc(content.stories[0].slug)}"><span>${esc(content.cue)}</span></a>
      </header>
      <section class="tour" id="work" aria-label="Work">
        <div class="book">
          <div class="book__leaves">
          ${content.stories.map(renderStory).join("\n          ")}
          </div>
          <a class="button button--quiet book__close" href="#top">Back to start</a>
          <nav class="turns" aria-label="Turn the page">
            <a class="turn turn--back" href="#top" aria-label="Back to start"></a>
            <p class="turns__page" aria-live="polite"><span>Page </span><span class="turns__number">1 of ${pageCount}</span></p>
            <a class="turn turn--next" href="#${esc(content.stories[1].slug)}"><span>Next: ${esc(content.stories[1].tag)}</span></a>
          </nav>
        </div>
        <!-- Scrolling past one of these turns to its page. -->
        <div class="steps">${content.stories.map((s) => `<div class="step" id="${esc(s.slug)}"></div>`).join("")}</div>
      </section>
      <div class="finale">
        <a class="cue" href="#school"><span>${esc(content.more)}</span></a>
      </div>
    </div>

    <div class="stage">
      <canvas class="stage__world" aria-hidden="true"></canvas>
      <div class="nametags" aria-hidden="true">
        ${tags}
      </div>
      <div class="writing" aria-hidden="true">
        ${'<span class="sign"></span>'.repeat(6)}
        <p class="caption"><span></span><span></span></p>
        <p class="tally"></p>
      </div>
      <div class="controls" hidden>
        <button type="button" class="button button--quiet" data-walk>Walk around</button>
      </div>
      <div class="crosshair" aria-hidden="true"></div>
      <p class="walk-hint" aria-live="polite"></p>
    </div>
  </main>

  <div class="ground">
    <canvas class="band" data-band="surface" aria-hidden="true"></canvas>
    <div class="ground__body">
      <section id="school" aria-labelledby="school-title">
        <h2 class="ground__title" id="school-title">School</h2>
        <div class="schools">
        ${content.schools.map(renderSchool).join("\n        ")}
        </div>
      </section>
      ${content.groups.map(renderGroup).join("\n      ")}
      <section class="contact" id="contact" aria-labelledby="contact-title">
        ${renderPhoto(content.photos?.[0])}
        <div>
          <h2 class="contact__title" id="contact-title">Say hi</h2>
          <p class="contact__email"><a href="mailto:${esc(content.email)}">${esc(content.email)}</a></p>
          <p class="contact__now">${prose(content.now)} Available ${esc(content.available)}.</p>
          <p class="contact__links">
          ${renderLinks(content.links)}
          ${external(resume.href, resume.label)}
          </p>
        </div>
      </section>
      <footer class="footer">
        <p>${esc(content.name)}, ${esc(content.location)}</p>
        <p>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p>
      </footer>
    </div>
    <canvas class="band" data-band="floor" aria-hidden="true"></canvas>
  </div>

  <script type="module" src="./src/main.ts"></script>
</body>
</html>
`;

writeFileSync(OUT_PATH, html);
console.log(`\n  ✓ Generated index.html (${(html.length / 1024).toFixed(1)} KB)`);

// ── Gated resume (/generate) ──────────────────────────────────────────────
// A password page that decrypts the encrypted resume PDF
// (public/generate/resume.enc.json) in the browser and shows it in the PDF
// viewer. No worker: the plaintext PDF only exists after the browser decrypts
// it, so the real phone number is never served as a static asset. The PDF is
// produced by scripts/encrypt-resume.mjs.
function buildGeneratePage() {
  const tmplPath = join(import.meta.dirname, "generate.html.tmpl");
  if (!existsSync(tmplPath)) return; // keep the index build working without it
  const genDir = join(PUBLIC_DIR, "generate");
  mkdirSync(genDir, { recursive: true });
  writeFileSync(join(genDir, "index.html"), readFileSync(tmplPath, "utf-8"));
  console.log(`  ✓ Generated generate/index.html (gated resume PDF)`);
}

buildGeneratePage();
