// Lets the site be installed and opened without internet. Always the network first, so nobody sees old prices while online;
// without it, what was opened the last time.
const CACHE = 'precrtano-1';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: asks the server whether a file has changed, so that an old file is never mixed with new ones after an update.
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(answer => {
    if (answer.ok) { const copy = answer.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})); }
    return answer;
  }).catch(async problem => {
    const kept = await caches.match(e.request, { ignoreSearch: true });
    if (kept) return kept;
    throw problem;
  }));
});
