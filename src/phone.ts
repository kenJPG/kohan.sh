import { createBand } from './bands';
import { drawCave } from './ground/cave';
import { arrive } from './ground/arrive';
import { setSail } from './ground/sea';
import { wakeIsland } from './isle';
import { TILES_URL } from './world/blocks';

// The page for phones. Everything on it can be read before any of this has loaded.
const missing = (error: unknown) => console.warn('Some scenery is missing.', error);

const atlas = Object.assign(new Image(), { src: TILES_URL });
void atlas.decode().then(() => document.querySelectorAll<HTMLCanvasElement>('.band').forEach((band) => createBand(band, atlas)), missing);
drawCave().catch(missing);
setSail({ rises: true }).catch(missing);
// The island first, since it is what people see; the small scenes below it once it is going.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  arrive();
  wakeIsland().catch(missing).then(() => import('./scenes')).then(({ playScenes }) => playScenes()).catch(missing);
}
