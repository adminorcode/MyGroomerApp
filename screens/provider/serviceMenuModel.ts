import type { ServiceSpecies } from '../../types/provider.types'

export type SizeKey = 'small' | 'medium' | 'large'

/** Plano 074: cão tem um valor por porte; gato tem um só e não é um porte. */
export type ValueKey = SizeKey | 'cat'

export const SIZE_KEYS: SizeKey[] = ['small', 'medium', 'large']

export const SIZE_LABELS: Record<SizeKey, string> = {
  small: 'Pequeno',
  medium: 'Médio',
  large: 'Grande',
}

export type MenuSuggestion = {
  service_id: string
  name: string
  description: string | null
  category_id: string
  category_name: string
}

export type MenuType = { id: string; name: string }
export type MenuCategory = { id: string; name: string }

export type MenuOffer = {
  id: string
  service_id: string | null
  custom_name: string | null
  category_id: string | null
  category_name: string | null
  name: string
  description: string | null
  is_active: boolean
  professional_type_id: string | null
  professional_type_name: string | null
  species: ServiceSpecies[]
  prices: Record<ValueKey, number | null>
  durations_minutes: Record<ValueKey, number | null>
}

export type ServiceMenu = {
  offers: MenuOffer[]
  suggestions: MenuSuggestion[]
  types: MenuType[]
  categories: MenuCategory[]
}

export type DraftOffer = {
  key: string
  id?: string
  service_id: string | null
  custom_name: string
  category_id: string | null
  name: string
  description: string
  is_active: boolean
  professional_type_id: string | null
  professionalTypeName: string | null
  species: ServiceSpecies[]
  prices: Record<ValueKey, string>
  durations: Record<ValueKey, string>
  suggestion: MenuSuggestion | null
}

export type DraftState = {
  offers: DraftOffer[]
  suggestions: MenuSuggestion[]
  types: MenuType[]
  categories: MenuCategory[]
}

export type ParsedNumber = { ok: true; value: number | null } | { ok: false }

export const NEED_SPECIES = 'Escolha ao menos uma espécie atendida.'

export const blankValues = (): Record<ValueKey, string> => ({ small: '', medium: '', large: '', cat: '' })

/** Valores que aparecem no editor: só os das espécies marcadas. */
export function visibleKeys(species: ServiceSpecies[]): ValueKey[] {
  return [
    ...(species.includes('dog') ? SIZE_KEYS : []),
    ...(species.includes('cat') ? ['cat' as const] : []),
  ]
}

/** Desmarcar esconde os valores, que continuam no rascunho. */
export function toggleSpecies(current: ServiceSpecies[], species: ServiceSpecies): ServiceSpecies[] {
  const next = current.includes(species) ? current.filter(item => item !== species) : [...current, species]
  return (['dog', 'cat'] as const).filter(item => next.includes(item))
}

export function moneyToInput(value: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return ''
  return Number(value).toFixed(2).replace('.', ',')
}

export function parseMoney(input: string): ParsedNumber {
  const trimmed = input.trim()
  if (!trimmed) return { ok: true, value: null }
  const normalized = trimmed.replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return { ok: false }
  const value = Number(normalized)
  if (!(value > 0) || value > 100000) return { ok: false }
  return { ok: true, value }
}

export function parseMinutes(input: string): ParsedNumber {
  const trimmed = input.trim()
  if (!trimmed) return { ok: true, value: null }
  if (!/^\d+$/.test(trimmed)) return { ok: false }
  const value = Number(trimmed)
  if (value < 1 || value > 600) return { ok: false }
  return { ok: true, value }
}

export function offerTitle(offer: DraftOffer): string {
  return offer.name.trim() || offer.custom_name.trim() || 'Novo serviço'
}

export function toDraftState(menu: ServiceMenu): DraftState {
  return {
    types: menu.types,
    categories: menu.categories,
    suggestions: menu.suggestions,
    offers: menu.offers.map(offer => ({
      key: offer.id,
      id: offer.id,
      service_id: offer.service_id,
      custom_name: offer.custom_name ?? '',
      category_id: offer.category_id,
      name: offer.name,
      description: offer.description ?? '',
      is_active: offer.is_active,
      professional_type_id: offer.professional_type_id,
      professionalTypeName: offer.professional_type_name,
      species: offer.species,
      prices: {
        small: moneyToInput(offer.prices.small),
        medium: moneyToInput(offer.prices.medium),
        large: moneyToInput(offer.prices.large),
        cat: moneyToInput(offer.prices.cat),
      },
      durations: {
        small: offer.durations_minutes.small == null ? '' : String(offer.durations_minutes.small),
        medium: offer.durations_minutes.medium == null ? '' : String(offer.durations_minutes.medium),
        large: offer.durations_minutes.large == null ? '' : String(offer.durations_minutes.large),
        cat: offer.durations_minutes.cat == null ? '' : String(offer.durations_minutes.cat),
      },
      suggestion: null,
    })),
  }
}

function isEmpty(item: ParsedNumber) {
  return item.ok && item.value == null
}

/** Serviço próprio recém-adicionado em que nada foi preenchido: não é enviado nem validado. */
function isUntouched(offer: DraftOffer) {
  return !offer.id && !offer.service_id && !offer.custom_name.trim() && !offer.description.trim() && offer.species.length === 0
}

export function menuIssue(offers: DraftOffer[], typeIds: Set<string>): string | null {
  for (const offer of offers) {
    if (isUntouched(offer)) continue
    // Só as espécies marcadas: um valor inválido escondido não teria motivo visível.
    const keys = visibleKeys(offer.species)
    const money = keys.map(key => parseMoney(offer.prices[key]))
    const durations = keys.map(key => parseMinutes(offer.durations[key]))
    if (money.some(item => !item.ok) || durations.some(item => !item.ok)) {
      return 'Informe preços maiores que zero, com no máximo duas casas decimais, e durações inteiras de 1 a 600 minutos.'
    }
    if (!offer.is_active) {
      // A API exige a espécie também no serviço pausado.
      if (offer.species.length === 0) return NEED_SPECIES
      continue
    }
    if (!offer.service_id && !offer.custom_name.trim()) return 'Informe o nome do serviço.'
    if (!offer.service_id && !offer.category_id) return 'Escolha a categoria do serviço.'
    if (!offer.professional_type_id) return 'Escolha o tipo de cada serviço ativo antes de continuar.'
    if (!typeIds.has(offer.professional_type_id)) {
      return 'Não é possível publicar serviço em um tipo que a conta não escolheu ou que está inativo.'
    }
    if (offer.species.length === 0) return NEED_SPECIES
    const undescribed = !offer.description.trim()
    const missing = keys.filter((_, index) => isEmpty(money[index]) || isEmpty(durations[index]))
    if (offer.species.includes('dog') && (undescribed || missing.some(key => key !== 'cat'))) {
      return 'Complete a descrição, o preço e a duração de cada porte antes de continuar.'
    }
    if (undescribed || missing.length > 0) {
      return 'Complete a descrição, o preço e a duração para gato antes de continuar.'
    }
  }
  return null
}

function valueOrNull(item: ParsedNumber) {
  return item.ok ? item.value : null
}

export function toMenuPayload(offers: DraftOffer[]) {
  return offers.flatMap(offer => {
    if (isUntouched(offer)) return []
    const price = (key: ValueKey) => valueOrNull(parseMoney(offer.prices[key]))
    const minutes = (key: ValueKey) => valueOrNull(parseMinutes(offer.durations[key]))
    return [{
      ...(offer.id ? { id: offer.id } : {}),
      service_id: offer.service_id,
      custom_name: offer.service_id ? null : offer.custom_name.trim() || null,
      category_id: offer.category_id,
      professional_type_id: offer.professional_type_id,
      description: offer.description.trim() || null,
      is_active: offer.is_active,
      species: offer.species,
      prices: { small: price('small'), medium: price('medium'), large: price('large'), cat: price('cat') },
      durations_minutes: { small: minutes('small'), medium: minutes('medium'), large: minutes('large'), cat: minutes('cat') },
    }]
  })
}

export function emptyCustom(key: string, categoryId: string | null, typeId: string | null, typeName: string | null): DraftOffer {
  return {
    key,
    service_id: null,
    custom_name: '',
    category_id: categoryId,
    name: '',
    description: '',
    is_active: true,
    professional_type_id: typeId,
    professionalTypeName: typeName,
    species: [],
    prices: blankValues(),
    durations: blankValues(),
    suggestion: null,
  }
}
