// Where each scene is on the island, and how to frame it on its own. Plain JavaScript, because scripts/generate.mjs reads it too.
/** @type {Record<string, { box: number[], yaw: number, pitch: number, more: number[][], deep?: number, label: string }>} */
export const PIECES = {
  raid: { box: [1, 7, -21, 23, 19, -10], yaw: 0.5, pitch: 0.36, more: [[2.6, 19.2, -15.6], [10.5, 20.4, -25.6], [25.9, 14, -13.2], [10.5, 21, -18.5]], label: 'Planes calling the control tower as they land' },
  resumify: { box: [-12, 0, -10, 7, 5, 0], yaw: 0.42, pitch: 0.4, more: [[-4.5, 8, -6.5]], label: 'Villagers getting resumes at a library' },
  govtech: { box: [11, 0, -3, 29, 3, 6], yaw: 0.5, pitch: 0.46, more: [[12, 5, 3], [15.5, 6.2, 5]], label: 'Animals being spotted and sorted into pens' },
  bifrost: { box: [-24, 4, -26, -7, 8, -16], yaw: 0.36, pitch: 0.4, more: [[-14, 12, -24], [-8, 12, -24]], label: 'An iron golem having its picture taken' },
  'minecraft-agent': { box: [-10, -2, 15, 8, 0, 23], yaw: 0.46, pitch: 0.5, more: [[7.6, 1.6, 19.6]], label: 'An AI agent harvesting wheat' },
  'nus-college-club': { box: [9, -2, 15, 29, 1, 25], yaw: 0.42, pitch: 0.46, more: [[16.5, 4, 19], [16.5, 4, 22]], label: 'Guests showing tickets at a dinner' },
};
/** How far back the camera stands, in blocks. Far enough that near corners do not loom. */
export const FAR = 70;
/** Room round a piece for whatever flies past its edges, as a share of its width. */
export const ROOM = { x: 0.0735, y: 0.12 };
/** @param {(typeof PIECES)[string]} p */
export function fit(p) {
  const [x0, y0, z0, x1, y1, z1] = p.box, pts = [...p.more];
  for (const x of [x0, x1 + 1]) for (const y of [y0 - (p.deep ?? 1), y1]) for (const z of [z0, z1 + 1]) pts.push([x, y, z]);
  const target = [(x0 + x1 + 1) / 2, (y0 + y1) / 2, (z0 + z1 + 1) / 2];
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const yaw of [p.yaw - 0.1, p.yaw, p.yaw + 0.1]) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    for (const q of pts) {
      const [x, y, z] = q.map((v, i) => v - target[i]);
      const w = FAR - (x * sy * cp + y * sp + z * cy * cp);
      const X = (x * cy - z * sy) / w, Y = (-x * sp * sy + y * cp - z * sp * cy) / w;
      a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y);
    }
  }
  return { target, wide: b - a, tall: d - c, midX: (a + b) / 2, midY: (c + d) / 2, aspect: (b - a) / (d - c) };
}
