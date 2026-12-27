import { createBand } from './bands';
import { drawCave } from './ground/cave';
import { setSail } from './ground/sea';
import { TILES_URL } from './world/blocks';

// The page for phones. Everything on it can be read before any of this has loaded.
const missing = (error: unknown) => console.warn('Some scenery is missing.', error);

const atlas = Object.assign(new Image(), { src: TILES_URL });
void atlas.decode().then(() => document.querySelectorAll<HTMLCanvasElement>('.band').forEach((band) => createBand(band, atlas)), missing);
drawCave().catch(missing);
setSail().catch(missing);
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) import('./scenes').then(({ playScenes }) => playScenes()).catch(missing);
