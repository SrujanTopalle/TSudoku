// Change the version on every release, otherwise phones keep the old files.
const CACHE = 'sudoku-v8';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'clock.js',
  'dom.js',
  'hint.js',
  'start-screen.js',
  'stats-screen.js',
  'storage.js',
  'wheel.js',
  'game-screen.js',
  'game.js',
  'generator-worker.js',
  'generator.js',
  'grader.js',
  'solver.js',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // 'reload' skips the browser's HTTP cache, so a new version gets new files.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Other sites on the same github.io domain share this storage.
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('sudoku-') && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((cached) => cached || fetch(event.request))
  );
});
