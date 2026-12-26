const CACHE = 'irab-2-__VERSION__'
const FILES = __FILES__
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE); await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))
    // النسخة الأولى لا تعرف زر التحديث، فنحلّ محلها مباشرة. بعدها ينتظر التحديث موافقة المستخدم
    const old = (await caches.keys()).filter(k => k.startsWith('irab-') && k !== CACHE)
    if (!old.some(k => k.startsWith('irab-2-'))) await self.skipWaiting()
  })())
})
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting() })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('irab-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await c.match('./index.html') : undefined) ?? fetch(e.request)))
})
