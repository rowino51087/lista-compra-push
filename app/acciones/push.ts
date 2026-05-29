'use server'

import webpush from 'web-push'
import { prisma } from '@/lib/prisma'

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
)

export async function enviarNotificacionPush(titulo: string, cuerpo: string, url = '/lista') {
  const suscripciones = await prisma.suscripcionPush.findMany()
  if (suscripciones.length === 0) return

  const payload = JSON.stringify({ titulo, cuerpo, url })

  await Promise.allSettled(
    suscripciones.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { urgency: 'high', TTL: 60 }
        )
      } catch (error: unknown) {
        const err = error as { statusCode?: number }
        // El navegador devuelve 410 o 404 cuando el endpoint ya no es válido (app desinstalada)
        if (err.statusCode === 410 || err.statusCode === 404) {
          await prisma.suscripcionPush.delete({ where: { endpoint: sub.endpoint } })
        }
      }
    })
  )
}
