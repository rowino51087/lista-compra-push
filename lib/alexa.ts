import {
  SkillBuilders,
  getRequestType,
  getIntentName,
  getSlotValue,
} from 'ask-sdk-core'
import type { RequestHandler, ErrorHandler as AlexaErrorHandler } from 'ask-sdk-core'
import { prisma } from './prisma'
import { revalidatePath } from 'next/cache'
import { enviarNotificacionPush } from '@/app/acciones/push'

// ─── Búsqueda por similitud ────────────────────────────────────────────────

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
}

function calcularPuntuacion(nombreArticulo: string, busqueda: string): number {
  const n = normalizarTexto(nombreArticulo)
  const b = normalizarTexto(busqueda)

  if (n === b) return 100
  if (n.startsWith(b)) return 85
  if (b.startsWith(n)) return 80
  if (n.includes(b)) return 70
  if (b.includes(n)) return 65

  const palabras = b.split(/\s+/).filter((p) => p.length > 2)
  if (palabras.length === 0) return 0

  const coincidencias = palabras.filter((p) => n.includes(p)).length
  if (coincidencias === palabras.length) return 55
  if (coincidencias > 0) return 20 + (coincidencias / palabras.length) * 30

  return 0
}

async function buscarMejorTienda(nombreBuscado: string) {
  const tiendas = await prisma.tienda.findMany()

  const puntuadas = tiendas.map((t) => ({
    tienda: t,
    puntuacion: calcularPuntuacion(t.nombre, nombreBuscado),
  }))

  const mejor = puntuadas
    .filter((p) => p.puntuacion >= 30)
    .sort((a, b) => b.puntuacion - a.puntuacion)[0]

  return mejor?.tienda ?? null
}

async function buscarMejorArticulo(nombreBuscado: string) {
  const articulos = await prisma.articulo.findMany({
    include: { tienda: true },
  })

  const puntuados = articulos.map((a) => ({
    articulo: a,
    puntuacion: calcularPuntuacion(a.nombre, nombreBuscado),
  }))

  const mejor = puntuados
    .filter((p) => p.puntuacion >= 30)
    .sort((a, b) => b.puntuacion - a.puntuacion)[0]

  return mejor?.articulo ?? null
}

// ─── Lógica de añadir a la lista ──────────────────────────────────────────

async function anadirArticuloALista(articuloId: number, tiendaId: number | null, cantidad: number, nombreArticulo: string) {
  const itemExistente = await prisma.listaCompraItem.findFirst({
    where: { articuloId, tiendaId },
  })

  if (itemExistente) {
    await prisma.listaCompraItem.update({
      where: { id: itemExistente.id },
      data: { cantidad: itemExistente.cantidad + cantidad },
    })
  } else {
    await prisma.listaCompraItem.create({
      data: { articuloId, tiendaId, cantidad },
    })
  }

  await prisma.articulo.update({
    where: { id: articuloId },
    data: { apuntado: true },
  })

  revalidatePath('/lista')
  try { await enviarNotificacionPush('Alexa añadió "${nombreArticulo}"', `Alexa añadió "${nombreArticulo}" a la lista`) } catch {}
}

// ─── Handlers ─────────────────────────────────────────────────────────────

const LaunchRequestHandler: RequestHandler = {
  canHandle(input) {
    return getRequestType(input.requestEnvelope) === 'LaunchRequest'
  },
  handle(input) {
    return input.responseBuilder
      .speak('Hola, puedo añadir artículos a tu lista de la compra. Dime el nombre del artículo que quieres añadir.')
      .reprompt('Di el nombre del artículo que quieres añadir a la lista.')
      .getResponse()
  },
}

const AnadirArticuloIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === 'IntentRequest' &&
      getIntentName(input.requestEnvelope) === 'AnadirArticuloIntent'
    )
  },
  async handle(input) {
    const nombreSlot = getSlotValue(input.requestEnvelope, 'articulo')

    if (!nombreSlot) {
      return input.responseBuilder
        .speak('No he entendido el nombre del artículo. Por favor, inténtalo de nuevo.')
        .reprompt('¿Qué artículo quieres añadir a la lista?')
        .getResponse()
    }

    const articulo = await buscarMejorArticulo(nombreSlot)

    if (!articulo) {
      return input.responseBuilder
        .speak('No encuentro ese artículo en tus artículos.')
        .getResponse()
    }

    await anadirArticuloALista(articulo.id, articulo.tiendaId, articulo.cantidadPorDefecto, articulo.nombre)

    const unidades = articulo.cantidadPorDefecto === 1 ? 'unidad' : 'unidades'
    const partiendaTienda = articulo.tienda
      ? ` en la tienda ${articulo.tienda.nombre}`
      : ''
    const mensaje = `Añadido ${articulo.cantidadPorDefecto} ${unidades} de ${articulo.nombre} a mis compras${partiendaTienda}.`

    return input.responseBuilder.speak(mensaje).getResponse()
  },
}

const ConsultarTiendaIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === 'IntentRequest' &&
      getIntentName(input.requestEnvelope) === 'ConsultarTiendaIntent'
    )
  },
  async handle(input) {
    const nombreSlot = getSlotValue(input.requestEnvelope, 'tienda')

    if (!nombreSlot) {
      return input.responseBuilder
        .speak('No he entendido el nombre de la tienda. ¿De qué tienda quieres saber?')
        .reprompt('¿De qué tienda quieres ver la lista?')
        .getResponse()
    }

    const tienda = await buscarMejorTienda(nombreSlot)

    if (!tienda) {
      return input.responseBuilder
        .speak(`No encuentro ninguna tienda llamada ${nombreSlot}.`)
        .getResponse()
    }

    const items = await prisma.listaCompraItem.findMany({
      where: { tiendaId: tienda.id, tachado: false },
      include: { articulo: true },
      orderBy: [
        { articulo: { categoria: { nombre: 'asc' } } },
        { articulo: { nombre: 'asc' } },
      ],
    })

    if (items.length === 0) {
      const tachadosCount = await prisma.listaCompraItem.count({
        where: { tiendaId: tienda.id, tachado: true },
      })
      if (tachadosCount > 0) {
        const art = tachadosCount === 1 ? 'artículo' : 'artículos'
        return input.responseBuilder
          .speak(`En ${tienda.nombre} tienes ${tachadosCount} ${art} ya en el carrito. No quedan artículos pendientes.`)
          .getResponse()
      }
      return input.responseBuilder
        .speak(`No tienes ningún artículo pendiente en ${tienda.nombre}.`)
        .getResponse()
    }

    const partes = items.map((item) => {
      const ud = item.cantidad === 1 ? 'unidad' : 'unidades'
      return `${item.cantidad} ${ud} de ${item.articulo.nombre}`
    })

    let listado: string
    if (partes.length === 1) {
      listado = partes[0]
    } else {
      const ultimo = partes.pop()!
      listado = `${partes.join(', ')} y ${ultimo}`
    }

    return input.responseBuilder
      .speak(`En ${tienda.nombre} tienes pendiente: ${listado}.`)
      .getResponse()
  },
}

const HelpIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === 'IntentRequest' &&
      getIntentName(input.requestEnvelope) === 'AMAZON.HelpIntent'
    )
  },
  handle(input) {
    return input.responseBuilder
      .speak('Puedes decirme: añade leche a mis compras. O preguntarme: ¿qué tengo en la tienda Mercadona? ¿Qué quieres hacer?')
      .reprompt('¿Qué quieres hacer?')
      .getResponse()
  },
}

const CancelAndStopIntentHandler: RequestHandler = {
  canHandle(input) {
    return (
      getRequestType(input.requestEnvelope) === 'IntentRequest' &&
      (getIntentName(input.requestEnvelope) === 'AMAZON.CancelIntent' ||
        getIntentName(input.requestEnvelope) === 'AMAZON.StopIntent')
    )
  },
  handle(input) {
    return input.responseBuilder.speak('Hasta luego.').withShouldEndSession(true).getResponse()
  },
}

const ErrorHandler: AlexaErrorHandler = {
  canHandle() {
    return true
  },
  handle(input, error) {
    console.error('Error en Alexa skill:', error)
    return input.responseBuilder
      .speak('Ha ocurrido un error. Por favor, inténtalo de nuevo.')
      .getResponse()
  },
}

// ─── Skill ────────────────────────────────────────────────────────────────

export const alexaSkill = SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    AnadirArticuloIntentHandler,
    ConsultarTiendaIntentHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler
  )
  .addErrorHandlers(ErrorHandler)
  .create()
