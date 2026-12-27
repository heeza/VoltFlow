const OPEN_FREE_MAP = 'https://tiles.openfreemap.org/planet';

/** A function from a tile key to its bytes: from tiles that came with the page, or from the open map service. */
export async function tileSource(packed) {
  if (packed) {
    return async (key) => {
      if (!packed[key]) return null;
      const bytes = Uint8Array.from(atob(packed[key]), (c) => c.charCodeAt(0));
      return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    };
  }
  const about = await fetch(OPEN_FREE_MAP).then((r) => r.json()).catch(() => null);
  if (!about) return async () => null;
  return async (key) => {
    const [x, y] = key.split('/');
    const url = about.tiles[0].replace('{z}', '14').replace('{x}', x).replace('{y}', y);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const reply = await fetch(url).catch(() => null);
      if (reply?.status === 404 || reply?.status === 204) return null;
      if (reply?.ok) return new Uint8Array(await reply.arrayBuffer());
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
    return null;
  };
}
