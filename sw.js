const APP_CACHE = 'igc-analyser-app-v1';
const TRACKS_CACHE = 'flight-book-tracks-v1'; // Shared with flight_book
const CDN_CACHE = 'igc-analyser-cdn-v1';
const TILES_CACHE = 'igc-analyser-tiles-v1';
const VALID_CACHES = [APP_CACHE, CDN_CACHE, TILES_CACHE];
const MAX_CACHED_TILES = 400;

const APP_SHELL_URLS = [
    './',
    './index.html',
    './index.css',
    './common.js',
    './flight.js',
    './geoparagliding.js',
    './igc-parser.js',
    './measure.js',
    './measure.css',
    './ressources/green.png',
    './ressources/marker-icon-g.png',
    './ressources/marker-icon-r.png',
    './ressources/paraglider.png',
    './ressources/view.png'
];

const CDN_URLS = [
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'https://cdn.jsdelivr.net/npm/chart.js',
    'https://unpkg.com/gpxparser@3.0.8/dist/GPXParser.min.js'
];

const CDN_HOSTS = new Set([
    'unpkg.com',
    'cdn.jsdelivr.net',
    'cesium.com'
]);

function isTileRequest(url) {
    return (
        (url.hostname === 'data.geopf.fr' && url.pathname.includes('/wmts')) ||
        url.hostname.endsWith('.tile.openstreetmap.fr') ||
        url.hostname.endsWith('.tile.opentopomap.org') ||
        url.hostname === 'server.arcgisonline.com'
    );
}

function isTrackRequest(url) {
    const path = url.pathname.toLowerCase();
    return (
        path.endsWith('.igc') ||
        path.endsWith('.gpx') ||
        (url.hostname.endsWith('.supabase.co') && path.includes('/storage/v1/object/'))
    );
}

async function precacheUrls(cacheName, urls) {
    const cache = await caches.open(cacheName);
    await Promise.allSettled(
        urls.map(async (url) => {
            try {
                const response = await fetch(url);
                if (response && (response.ok || response.type === 'opaque')) {
                    await cache.put(url, response);
                }
            } catch (_) {
                // Ignore individual offline precache failures
            }
        })
    );
}

async function trimCache(cacheName, maxEntries) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
        const overflow = keys.length - maxEntries;
        await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
    }
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        Promise.all([
            precacheUrls(APP_CACHE, APP_SHELL_URLS),
            precacheUrls(CDN_CACHE, CDN_URLS)
        ]).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key.startsWith('igc-analyser-') && !VALID_CACHES.includes(key))
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

async function networkFirst(request, cacheName, { ignoreSearch = false } = {}) {
    const cache = await caches.open(cacheName);
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            cache.put(request, response.clone());
            return response;
        }
        const cached = await cache.match(request, { ignoreSearch });
        return cached || response;
    } catch (err) {
        const cached = await cache.match(request, { ignoreSearch });
        if (cached) return cached;
        throw err;
    }
}

async function cacheFirst(request, cacheName, { maxEntries = 0 } = {}) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone()).then(() => {
            if (maxEntries > 0) trimCache(cacheName, maxEntries);
        });
    }
    return response;
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // 1. Track files (.igc / .gpx) -> Shared cache-first with flight_book
    if (isTrackRequest(url)) {
        event.respondWith(cacheFirst(request, TRACKS_CACHE));
        return;
    }

    // 2. Map tiles -> Cache-first with cap so visited flight sites remain visible offline
    if (isTileRequest(url)) {
        event.respondWith(cacheFirst(request, TILES_CACHE, { maxEntries: MAX_CACHED_TILES }));
        return;
    }

    // 3. External CDNs -> Cache-first
    if (CDN_HOSTS.has(url.hostname)) {
        event.respondWith(cacheFirst(request, CDN_CACHE));
        return;
    }

    // 4. Same-origin app shell -> Network-first with cache fallback
    if (url.origin === self.location.origin) {
        const isHtmlNav = request.mode === 'navigate' || url.pathname.endsWith('.html');
        event.respondWith(networkFirst(request, APP_CACHE, { ignoreSearch: isHtmlNav }));
    }
});
