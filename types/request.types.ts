import type { TravelFeeMode } from '../utils/travelFee'
import type { AreaStatus } from '../utils/serviceArea'

export type RequestGroup = 'pending' | 'accepted' | 'rejected'

export type RequestGroupFilter = RequestGroup | 'all'

/** Plano 036: aviso de possível conflito de um pedido pendente (só o profissional recebe). */
export type ScheduleWarning =
  | { kind: 'travel', other_starts_at: string }
  | { kind: 'daily_cap', load_minutes: number, cap_minutes: number }

export type IncomingRequest = {
  id: string
  group: RequestGroup
  booking_status: string
  pet_name: string | null
  customer_name: string | null
  service_name: string | null
  scheduled_at: string
  customer_location: string | null
  price: number | null
  /** Plano 059: taxa gravada no pedido; nula em pedidos anteriores. */
  travel_fee_mode?: TravelFeeMode | null
  travel_fee_amount?: number | null
  travel_fee_per_km?: number | null
  travel_round_trip_km?: number | null
  total_price?: number | null
  pet_weight_kg: number | null
  pet_photo_url: string | null
  pet_photo_id: string | null
  pet_has_stored_photo: boolean
  tutor_products?: string | null
  schedule_warnings?: ScheduleWarning[]
  /** Plano 038: gravado na criação; nulo em pedidos anteriores. */
  area_status?: AreaStatus | null
}

export type IncomingRequestsPayload = {
  timezone: string
  group: RequestGroupFilter
  page: number
  limit: number
  pending_today_count: number
  requests: IncomingRequest[]
}
