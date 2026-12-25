// Lets the site be installed and opened without internet. Always the network first, so nobody sees old prices while online;
// without it, what was opened the last time.
const CACHE = 'precrtano-1';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
async function get(e, how) {
  const answer = await fetch(e.request.url, how);
  if (answer.ok) { const copy = answer.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})); }
  return answer;
}
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Small pictures practically never change, so a kept one is shown at once.
  if (e.request.url.endsWith('.webp')) return e.respondWith(caches.match(e.request).then(kept => kept ?? get(e)));
  // no-cache: asks the server whether a file has changed, so that an old file is never mixed with new ones after an update.
  e.respondWith(get(e, { cache: 'no-cache' }).catch(async problem => {
    const kept = await caches.match(e.request, { ignoreSearch: true });
    if (kept) return kept;
    throw problem;
  }));
});
