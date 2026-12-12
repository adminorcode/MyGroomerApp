/**
 * Plano 059: textos da taxa de deslocamento. Só formatam o que a API devolve; nenhum valor é
 * calculado no app.
 */
import { formatMoney } from './formatMoney'

export type TravelFeeMode = 'included' | 'fixed' | 'per_km'

/** Taxa do perfil público: o valor fixo ou a tarifa por km; 0 sem taxa. */
export type PublicTravelFee = { mode: TravelFeeMode, amount: number }

/** Taxa calculada pela API para o resumo e gravada no pedido. */
export type TravelFeeQuote = {
  mode: TravelFeeMode
  amount: number | null
  per_km: number | null
  round_trip_km: number | null
}

const kmFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatKm(km: number) {
  return `${kmFormat.format(km)} km`
}

export function travelFeeProfileLabel(fee: PublicTravelFee | null | undefined): string | null {
  if (!fee) return null
  if (fee.mode === 'included') return 'Sem taxa de deslocamento'
  if (fee.mode === 'fixed') return `Deslocamento: ${formatMoney(fee.amount)}`
  return `Deslocamento: ${formatMoney(fee.amount)} por km, ida e volta`
}

export type TravelFeeRow = {
  /** Valor da linha Deslocamento. */
  value: string
  /** Linha auxiliar: distância e tarifa, ou o aviso de cálculo indisponível. */
  detail: string | null
  /** O por km não pôde ser calculado (AC-04). */
  pending: boolean
}

export function travelFeeRowValue(quote: TravelFeeQuote | null | undefined): TravelFeeRow | null {
  if (!quote) return null
  if (quote.mode === 'included') return { value: 'Sem taxa', detail: null, pending: false }
  if (quote.mode === 'fixed') return { value: formatMoney(quote.amount ?? 0), detail: null, pending: false }
  const perKm = quote.per_km != null ? formatMoney(quote.per_km) : null
  if (quote.amount == null || quote.round_trip_km == null) {
    return {
      value: perKm ? `${perKm} por km` : 'A combinar',
      detail: 'Não foi possível calcular a distância',
      pending: true,
    }
  }
  return {
    value: formatMoney(quote.amount),
    detail: `${formatKm(quote.round_trip_km)} ida e volta${perKm ? ` · ${perKm}/km` : ''}`,
    pending: false,
  }
}

export const TOTAL_TO_AGREE = 'A combinar com o profissional'

export function totalLabel(total: number | null | undefined): string {
  return total == null ? TOTAL_TO_AGREE : formatMoney(total)
}

/** Monta a taxa a partir das colunas gravadas no pedido; null em pedidos anteriores ao 059. */
export function bookingTravelFee(booking: {
  travel_fee_mode?: TravelFeeMode | null
  travel_fee_amount?: number | null
  travel_fee_per_km?: number | null
  travel_round_trip_km?: number | null
}): TravelFeeQuote | null {
  if (!booking.travel_fee_mode) return null
  return {
    mode: booking.travel_fee_mode,
    amount: booking.travel_fee_amount ?? null,
    per_km: booking.travel_fee_per_km ?? null,
    round_trip_km: booking.travel_round_trip_km ?? null,
  }
}

/** Texto curto do cartão de solicitação do profissional. */
export function travelFeeShortLabel(quote: TravelFeeQuote | null): string | null {
  if (!quote) return null
  if (quote.mode === 'included') return 'Sem taxa de deslocamento'
  if (quote.amount == null) return 'Deslocamento a combinar'
  return `Deslocamento ${formatMoney(quote.amount)}`
}
