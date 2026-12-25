// Tiny ZRH: the service worker that lets the page be installed as an app (manifest.webmanifest). It keeps a copy of the
// page and its files as they were last loaded, so that the app opens even when the network is slow or gone, but it
// always asks the network first: a new version on Cloudflare is used as soon as it is there. The live data (/api/)
// and other sites (photos, flags) are left alone: never kept, never answered from the copy. So are the ground tiles
// (.webp, many MB): kept, they filled the phone's storage and memory, and iOS then closed and reloaded the app.
const CACHE = 'tiny-zrh-v5'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	)
})

self.addEventListener('fetch', (e) => {
	const req = e.request
	const url = new URL(req.url)
	if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.endsWith('.webp')) return
	e.respondWith(
		fetch(req)
			.then((res) => {
				// Only whole, good answers are kept (not partial ranges or errors).
				if (res.ok && res.status === 200) {
					const copy = res.clone()
					caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {})
				}
				return res
			})
			.catch(async () => (await caches.match(req, { ignoreSearch: req.mode === 'navigate' })) ?? (req.mode === 'navigate' ? caches.match('/') : Response.error())),
	)
})
