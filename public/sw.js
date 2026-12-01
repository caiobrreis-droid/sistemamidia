// Service worker: makes the app installable and shows push notifications.
// Kept framework-free and served from the site root so its scope covers the whole app.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Network passthrough; the app needs the server anyway (live board + login).
// Exception: files shared to the app from the phone's gallery (Web Share Target, Android).
// They are stashed in a cache and the app picks them up at /?share=1.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData()
        await caches.delete('share-inbox')
        const cache = await caches.open('share-inbox')
        const files = form.getAll('files').filter((f) => typeof f !== 'string')
        let i = 0
        for (const f of files) {
          i++
          await cache.put(
            `/shared/${i}`,
            new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(f.name || `arquivo-${i}`) } }),
          )
        }
        const text = [form.get('title'), form.get('text'), form.get('url')].filter(Boolean).join(String.fromCharCode(10))
        if (text) await cache.put('/shared/text', new Response(text))
      } catch (e) {
        console.warn('Falha ao receber arquivos compartilhados', e)
      }
      return Response.redirect('/?share=1', 303)
    })(),
  )
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data && event.data.text() }
  }
  const title = data.title || 'Estúdio Mídia'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const existing = all.find((c) => new URL(c.url).origin === self.location.origin)
      if (existing) {
        await existing.focus()
        existing.postMessage({ type: 'open', url })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
