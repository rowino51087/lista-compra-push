'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { usePush } from '@/hooks/usePush'

export function BotonNotificaciones() {
  const { suscrito, cargando, suscribirse, desuscribirse } = usePush()
  const [compatible, setCompatible] = useState(false)

  useEffect(() => {
    setCompatible(
      'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
    )
  }, [])

  if (!compatible) return null

  return (
    <button
      onClick={suscrito ? desuscribirse : suscribirse}
      disabled={cargando}
      title={suscrito ? 'Desactivar notificaciones' : 'Activar notificaciones'}
      className="rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
    >
      {suscrito ? <BellOff size={18} /> : <Bell size={18} />}
    </button>
  )
}
