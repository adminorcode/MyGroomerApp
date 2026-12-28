import { Pet } from '../../../types/pet.types'
import { CoverageProvider, ServiceSpecies } from '../../../types/provider.types'

export type SearchPanel = 'filtros' | 'ordenar' | 'preco' | 'avaliacao' | 'raio'
export type SearchSort = 'relevance' | 'price' | 'rating' | 'distance' | 'today'
export type SpeciesFilter = '' | ServiceSpecies
export type SearchFilterValues = {
  /** Plano 074: filtrada pela API, porque muda também o preço de cada serviço. */
  species: SpeciesFilter
  categoryId: string
  serviceId: string
  minPrice: number | null
  maxPrice: number | null
  minRating: number | null
  onlyReviewed: boolean
  maxKm: number | null
  sortKey: SearchSort
  professionalTypeId: string
}

/** Rascunho da folha "Filtros": os filtros da lista mais o "Hoje" do chip, para Limpar zerar tudo o que o contador soma. */
export type SearchFilterDraft = SearchFilterValues & { onlyToday: boolean }

export const DEFAULT_SEARCH_FILTERS: SearchFilterDraft = {
  species: '',
  categoryId: '',
  serviceId: '',
  minPrice: null,
  maxPrice: null,
  minRating: null,
  onlyReviewed: false,
  maxKm: null,
  sortKey: 'relevance',
  professionalTypeId: '',
  onlyToday: false,
}

export const SEARCH_SORTS: { id: SearchSort, name: string }[] = [
  { id: 'relevance', name: 'Relevância' },
  { id: 'distance', name: 'Mais próximos' },
  { id: 'price', name: 'Menor preço' },
  { id: 'rating', name: 'Melhor avaliação' },
  { id: 'today', name: 'Disponíveis hoje' },
]

export function sortLabel(sort: SearchSort) {
  return SEARCH_SORTS.find(item => item.id === sort)?.name ?? 'Relevância'
}

/** Conta os filtros aplicados que mudam quem aparece (a ordenação não conta). */
export function countSearchFilters(value: SearchFilterDraft) {
  return [
    Boolean(value.species),
    Boolean(value.categoryId),
    Boolean(value.serviceId),
    Boolean(value.professionalTypeId),
    value.minPrice != null || value.maxPrice != null,
    value.minRating != null || value.onlyReviewed,
    value.maxKm != null,
    value.onlyToday,
  ].filter(Boolean).length
}

/** Espécie que a busca já abre marcada: só quando todos os pets são cães ou todos são gatos. */
export function speciesFromPets(pets: Pet[] | undefined): SpeciesFilter {
  const first = pets?.[0]?.species
  if (!pets || !first || first === 'other') return ''
  return pets.every(pet => pet.species === first) ? first : ''
}

export function filterSearchProviders(providers: CoverageProvider[], filters: SearchFilterValues, onlyToday: boolean, typeName?: string) {
  const hasPrice = filters.minPrice != null || filters.maxPrice != null
  const type = typeName?.trim().toLocaleLowerCase('pt-BR')
  const matching: CoverageProvider[] = []
  for (const provider of providers) {
    if (onlyToday && !provider.available_today) continue
    if ((filters.onlyReviewed || filters.minRating != null) && provider.review_count <= 0) continue
    if (filters.minRating != null && Number(provider.average_rating) < filters.minRating) continue
    if (filters.maxKm != null && provider.distance_km > filters.maxKm) continue
    if (type && !provider.professional_types.some(name => name.toLocaleLowerCase('pt-BR') === type)) continue
    if (!hasPrice) {
      matching.push(provider)
      continue
    }
    const offers = provider.services.filter(service => {
      const price = Number(service.price)
      return Number.isFinite(price) && (filters.minPrice == null || price >= filters.minPrice) && (filters.maxPrice == null || price <= filters.maxPrice)
    })
    if (!offers.length) continue
    const cheapest = offers.reduce((left, right) => Number(left.price) <= Number(right.price) ? left : right)
    matching.push({ ...provider, services: offers, price: cheapest.price, id: cheapest.id, service_id: cheapest.service_id ?? provider.service_id, service_name: cheapest.service_name })
  }
  // Relevância preserva a ordem da API: não há score personalizado no contrato.
  if (filters.sortKey === 'relevance') return matching
  return matching.sort((left, right) => {
    if (filters.sortKey === 'price') return Number(left.price) - Number(right.price) || left.distance_km - right.distance_km
    if (filters.sortKey === 'rating') return Number(right.average_rating) - Number(left.average_rating) || right.review_count - left.review_count
    if (filters.sortKey === 'today') return Number(Boolean(right.available_today)) - Number(Boolean(left.available_today)) || left.distance_km - right.distance_km
    return left.distance_km - right.distance_km
  })
}

/**
 * Máscara de dinheiro dos campos mín./máx.: "R$ " + inteiro com milhar em ponto e até 2 centavos após a vírgula.
 * Sinal, letras e uma segunda vírgula não entram; colar "R$ 80,50" não duplica o prefixo.
 */
export function maskFilterPrice(text: string) {
  const cleaned = text.replace(/^\s*R\$\s*/i, '').replace(/[^\d,]/g, '')
  if (!cleaned) return ''
  const comma = cleaned.indexOf(',')
  const integerDigits = (comma === -1 ? cleaned : cleaned.slice(0, comma)).replace(/^0+(?=\d)/, '').slice(0, 9)
  const decimals = comma === -1 ? null : cleaned.slice(comma + 1).replace(/,/g, '').slice(0, 2)
  const integer = (integerDigits || (decimals != null ? '0' : '')).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  if (!integer) return ''
  return `R$ ${integer}${decimals != null ? `,${decimals}` : ''}`
}

/** Valor numérico já aplicado → texto mascarado do campo. */
export function priceFieldText(value: number | null) {
  if (value == null) return ''
  return maskFilterPrice(value.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 2 }))
}

/** Campos aceitam valores monetários pt-BR (com ou sem "R$") sem arredondamento implícito. */
export function parseFilterPrice(value: string): number | null | 'invalid' {
  const trimmed = value.trim().replace(/^R\$\s*/i, '').replace(/,$/, '')
  if (!trimmed) return null
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(trimmed)) return 'invalid'
  const number = Number(trimmed.replaceAll('.', '').replace(',', '.'))
  return Number.isFinite(number) && number <= Number.MAX_SAFE_INTEGER / 100 ? number : 'invalid'
}
