'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'

export function usePush() {
  const [suscrito, setSuscrito] = useState(false)
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    async function inicializar() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return

      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      setSuscrito(!!sub)

      // Si ya está suscrito o el permiso fue denegado, no pedir
      if (sub || Notification.permission === 'denied') return

      // Si ya se preguntó antes (el usuario eligió o cerró el diálogo), no volver a preguntar
      if (localStorage.getItem('push-preguntada')) return

      // Pedir automáticamente tras 3 segundos, igual que el modal de instalación PWA
      setTimeout(() => {
        localStorage.setItem('push-preguntada', '1')
        suscribirse()
      }, 3000)
    }
    inicializar()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function suscribirse() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      toast.error('Las notificaciones push no están disponibles en este navegador')
      return
    }
    setCargando(true)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') {
        toast.error('Permiso de notificaciones denegado')
        return
      }

      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64AUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) as BufferSource,
      })

      const respuesta = await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      })

      if (!respuesta.ok) throw new Error('Error al guardar suscripción')

      setSuscrito(true)
      toast.success('Notificaciones activadas')
    } catch {
      toast.error('Error al activar las notificaciones')
    } finally {
      setCargando(false)
    }
  }

  async function desuscribirse() {
    if (!('serviceWorker' in navigator)) return
    setCargando(true)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (!sub) return

      await fetch('/api/push', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      })

      await sub.unsubscribe()
      setSuscrito(false)
      toast.success('Notificaciones desactivadas')
    } catch {
      toast.error('Error al desactivar las notificaciones')
    } finally {
      setCargando(false)
    }
  }

  return { suscrito, cargando, suscribirse, desuscribirse }
}

function urlBase64AUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const array = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    array[i] = rawData.charCodeAt(i)
  }
  return array
}
