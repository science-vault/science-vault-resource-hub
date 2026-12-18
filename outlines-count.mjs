const output = document.querySelector('[data-outlines-count]');
const library = new URL(output.closest('a').href);
const format = new Intl.NumberFormat('en-AU');

async function readCatalogue(path) {
  const url = new URL(path, library);
  if (url.origin !== library.origin || !url.pathname.startsWith(library.pathname)) {
    throw new Error('Unexpected outline catalogue URL');
  }
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('Outline catalogue unavailable');
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Invalid outline catalogue');
  return data;
}

try {
  const [starter, manifest] = await Promise.all([
    readCatalogue('catalog.json'),
    readCatalogue('catalogue/uploads.json'),
  ]);
  const batches = await Promise.all(manifest.map(readCatalogue));
  const total = batches.reduce((count, rows) => count + rows.length, starter.length);
  output.textContent = format.format(total) + (total === 1 ? ' outline' : ' outlines');
} catch (error) {
  console.warn('Unable to refresh the outline count:', error);
}
