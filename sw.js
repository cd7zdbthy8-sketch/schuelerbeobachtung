// Netz zuerst (Updates kommen an), ohne Netz aus dem Zwischenspeicher.
const NAME = 'beobachtung-1';
const DATEIEN = ['./', 'index.html', 'app.js', 'kern.js', 'stil.css', 'manifest.json', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(DATEIEN))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(antwort => {
    if (antwort.ok) { const kopie = antwort.clone(); caches.open(NAME).then(c => c.put(e.request, kopie)); }
    return antwort;
  }).catch(() => caches.match(e.request)));
});
