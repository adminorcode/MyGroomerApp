/** Plano 038: bairros e cidades da área de atendimento. */
export type ServiceAreaPlace = {
  kind: 'city' | 'district'
  name: string
  city: string
  /** Sigla da UF. */
  state: string
}

export type ServiceAreaItem = ServiceAreaPlace & { mode: 'include' | 'exclude' }

export type AreaSuggestion = ServiceAreaPlace & { latitude: number, longitude: number }

/** Situação do endereço do pedido em relação à área. Só o profissional recebe. */
export type AreaStatus = 'inside' | 'outside' | 'unknown'

/** Acima desta distância da base, o item só entra na lista depois de confirmado (AC-13). */
export const FAR_AREA_KM = 50

const fold = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()

/** Mesma identidade usada pela API: tipo, nome, cidade e UF, sem acento nem caixa. */
export const areaKey = (place: ServiceAreaPlace) => [place.kind, fold(place.name), fold(place.city), place.state].join('|')

export const cityLabel = (city: string, state: string) => `${city} - ${state}`

export const areaLabel = (place: ServiceAreaPlace) => place.kind === 'city'
  ? cityLabel(place.name, place.state)
  : `${place.name}, ${cityLabel(place.city, place.state)}`

/** Nomes curtos em uma linha: "Moema, Canoas e mais 2". */
export function areaNames(places: ServiceAreaPlace[], limit = 3) {
  const names = places.map(place => place.name)
  if (names.length > limit) return `${names.slice(0, limit).join(', ')} e mais ${names.length - limit}`
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

type Point = { latitude: number, longitude: number }

/** Distância em linha reta, em km. */
export function straightDistanceKm(from: Point, to: Point) {
  const rad = (degrees: number) => degrees * Math.PI / 180
  const half = Math.sin(rad(to.latitude - from.latitude) / 2) ** 2
    + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(rad(to.longitude - from.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(half)))
}

export type AreaNotice = { title: string, line: string }

/** Pedido já encerrado não mostra aviso: não há mais o que decidir. */
export function areaNotice(status: AreaStatus | null | undefined, bookingStatus: string): AreaNotice | null {
  if (['cancelled', 'completed', 'rejected'].includes(bookingStatus)) return null
  if (status === 'outside') {
    return { title: 'Fora da sua área de atendimento', line: 'O endereço do tutor não está na área que você definiu.' }
  }
  if (status === 'unknown') {
    return { title: 'Bairro não identificado', line: 'Não foi possível confirmar se o endereço está na sua área.' }
  }
  return null
}
