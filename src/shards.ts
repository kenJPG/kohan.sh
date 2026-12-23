/** Throws a burst of block fragments out of a rectangle inside `stage`. */
export function burst(stage: HTMLElement, box: { x: number; y: number; w: number; h: number }, colours: string[], count = 16): void {
  for (let i = 0; i < count; i += 1) {
    const shard = document.createElement('span');
    shard.className = 'shard';
    shard.style.background = colours[Math.floor(Math.random() * colours.length)];
    const from = `translate(${box.x + Math.random() * box.w}px, ${box.y + Math.random() * box.h}px)`;
    shard.style.transform = from;
    stage.append(shard);

    const drift = (Math.random() - 0.5) * 160;
    const rise = -30 - Math.random() * 50;
    const fall = 90 + Math.random() * 70;
    shard
      .animate(
        [
          { transform: from, opacity: 1 },
          { transform: `${from} translate(${drift * 0.5}px, ${rise}px) rotate(${Math.random() * 180}deg)`, opacity: 1, offset: 0.35 },
          { transform: `${from} translate(${drift}px, ${fall}px) rotate(${Math.random() * 360}deg)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(0.3, 0.5, 0.6, 1)' }
      )
      .addEventListener('finish', () => shard.remove());
  }
}

/** Every pixel colour in a 16x16 region of an image, for matching shards. */
export function palette(image: HTMLImageElement, row = 0): string[] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, row * 16, 16, 16, 0, 0, 16, 16);
  const { data } = ctx.getImageData(0, 0, 16, 16);
  const colours: string[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) colours.push(`rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`);
  return colours;
}
