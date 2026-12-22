import { parseMoney, moneyToInput } from './serviceMenuModel'
import type { ServiceAreaItem } from '../../utils/serviceArea'

export const RADIUS_OPTIONS = [3, 5, 8, 10] as const
export type RadiusKm = (typeof RADIUS_OPTIONS)[number]
export type TravelFeeMode = 'included' | 'fixed' | 'per_km'

export type ServiceLocation = {
  address: string | null
  postal_code: string | null
  complement: string | null
  latitude: number | null
  longitude: number | null
  label: string | null
  /** Desligado, `radius_km` guarda o último raio e não conta na busca. */
  radius_enabled: boolean
  radius_km: RadiusKm | null
  areas: ServiceAreaItem[]
  travel_fee_mode: TravelFeeMode | null
  travel_fee_fixed: number | null
  travel_fee_per_km: number | null
}

export type LocatedPoint = {
  latitude: number
  longitude: number
  label: string
}

export const FEE_OPTIONS: { id: TravelFeeMode; label: string }[] = [
  { id: 'included', label: 'Sem taxa' },
  { id: 'fixed', label: 'Valor fixo' },
  { id: 'per_km', label: 'Por km' },
]

/** Modalidades que exigem um valor em reais (plano 059). */
export function feeNeedsAmount(mode: TravelFeeMode | null): mode is 'fixed' | 'per_km' {
  return mode === 'fixed' || mode === 'per_km'
}

export function cepDigits(value: string) {
  return value.replace(/\D/g, '').slice(0, 8)
}

export function formatCep(value: string) {
  const digits = cepDigits(value)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

/** Com o raio desligado, só as inclusões definem onde o profissional aparece. */
export function hasIncludedArea(areas: ServiceAreaItem[]) {
  return areas.some(item => item.mode === 'include')
}

export function canSaveLocation(input: {
  address: string
  postalCode: string
  radiusEnabled: boolean
  radiusKm: RadiusKm | null
  areas: ServiceAreaItem[]
  travelFeeMode: TravelFeeMode | null
  travelFeeValue: string
  located: boolean
}) {
  if (input.address.trim().length < 3 || cepDigits(input.postalCode).length !== 8) return false
  if (input.radiusEnabled ? input.radiusKm == null : !hasIncludedArea(input.areas)) return false
  if (!input.travelFeeMode) return false
  if (!input.located) return false
  if (feeNeedsAmount(input.travelFeeMode)) {
    const parsed = parseMoney(input.travelFeeValue)
    if (!parsed.ok || parsed.value == null || parsed.value <= 0) return false
  }
  return true
}

/** Valor da modalidade ativa; a outra modalidade nunca recebe valor. */
export function feeAmount(mode: TravelFeeMode | null, value: string) {
  if (!feeNeedsAmount(mode)) return null
  const parsed = parseMoney(value)
  return parsed.ok ? parsed.value : null
}

/** Valor salvo da modalidade, para preencher o campo ao reabrir a tela. */
export function savedFeeValue(location: Pick<ServiceLocation, 'travel_fee_mode' | 'travel_fee_fixed' | 'travel_fee_per_km'>) {
  if (location.travel_fee_mode === 'fixed') return location.travel_fee_fixed
  if (location.travel_fee_mode === 'per_km') return location.travel_fee_per_km
  return null
}

export function feeInput(value: number | null) {
  return moneyToInput(value)
}
