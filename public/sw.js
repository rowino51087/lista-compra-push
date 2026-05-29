// Service Worker para MiLista PWA
// Proporciona funcionalidad offline básica, instalación y notificaciones push

const CACHE_NOMBRE = 'milista-v1'

// Archivos a cachear al instalar el SW
const ARCHIVOS_CACHE = [
  '/',
  '/lista',
  '/articulos',
  '/tiendas',
  '/categorias',
]

// Instalar: cachear los archivos esenciales
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NOMBRE).then((cache) => {
      return cache.addAll(ARCHIVOS_CACHE)
    })
  )
  self.skipWaiting()
})

// Activar: limpiar caches antiguos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((nombres) =>
      Promise.all(
        nombres
          .filter((nombre) => nombre !== CACHE_NOMBRE)
          .map((nombre) => caches.delete(nombre))
      )
    )
  )
  self.clients.claim()
})

// Fetch: estrategia "Network first, Cache fallback"
// Intentamos la red primero; si falla, usamos la caché
self.addEventListener('fetch', (event) => {
  // Solo interceptar peticiones GET del mismo origen
  if (event.request.method !== 'GET') return
  if (!event.request.url.startsWith(self.location.origin)) return

  // Las server actions (POST) no las interceptamos
  if (event.request.url.includes('/_next/')) {
    event.respondWith(fetch(event.request))
    return
  }

  event.respondWith(
    fetch(event.request)
      .then((respuesta) => {
        // Guardar copia en caché si la respuesta es válida
        if (respuesta && respuesta.status === 200) {
          const copiaRespuesta = respuesta.clone()
          caches.open(CACHE_NOMBRE).then((cache) => {
            cache.put(event.request, copiaRespuesta)
          })
        }
        return respuesta
      })
      .catch(() => {
        // Si falla la red, intentar desde caché
        return caches.match(event.request)
      })
  )
})

// Recibir notificación push del servidor
self.addEventListener('push', (event) => {
  const datos = event.data?.json() ?? { titulo: 'MiLista', cuerpo: 'La lista ha cambiado', url: '/lista' }

  event.waitUntil(
    // Si la app está en primer plano el polling ya actualizará la vista — no mostrar notificación
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientesAbiertos) => {
      const appEnFoco = clientesAbiertos.some((c) => c.visibilityState === 'visible')
      if (appEnFoco) return

      return self.registration.showNotification(datos.titulo, {
        body: datos.cuerpo,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        vibrate: [200, 100, 200],
        data: { url: datos.url || '/lista' },
      })
    })
  )
})

// Al pulsar la notificación: abrir o enfocar la app
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/lista'

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientesAbiertos) => {
      const clienteExistente = clientesAbiertos.find((c) => 'focus' in c)
      if (clienteExistente) {
        clienteExistente.navigate(url)
        return clienteExistente.focus()
      }
      return clients.openWindow(url)
    })
  )
})
