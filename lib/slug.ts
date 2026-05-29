export function crearSlug(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function encontrarTiendaPorSlug<T extends { nombre: string }>(
  tiendas: T[],
  slug: string
): T | undefined {
  return tiendas.find((t) => crearSlug(t.nombre) === slug)
}
