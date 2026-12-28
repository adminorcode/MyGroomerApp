import api from './api'
import { BookingStatus } from '../types/booking.types'

/** Épico 060, ticket 064: consulta de atendimentos pela equipe. Só leitura (D10). */
export type AdminBookingListItem = {
  id: string
  scheduled_at: string | null
  created_at: string | null
  booking_status: BookingStatus
  customer_id: string | null
  customer_name: string | null
  provider_user_id: string | null
  provider_name: string | null
  service_name: string | null
  pet_name: string | null
  price: number | null
}

export type AdminBookingPage = {
  items: AdminBookingListItem[]
  page: number
  page_size: number
  total: number
}

/** Filtros já validados: datas em AAAA-MM-DD (a API repete a validação). */
export type AdminBookingFilters = {
  status?: BookingStatus
  from?: string
  to?: string
  q?: string
  page: number
}

export type AdminBookingHistoryKind = 'created' | 'provider_rejected' | 'payment' | 'admin_status_change' | 'completed' | 'last_update'

export type AdminBookingHistoryEvent = {
  kind: AdminBookingHistoryKind | string
  at: string
  status: BookingStatus | null
  from_status: BookingStatus | null
  actor_name: string | null
  detail: string | null
}

export type AdminBookingDetail = AdminBookingListItem & {
  updated_at: string | null
  completed_at: string | null
  provider_rejected_at: string | null
  duration_minutes: number | null
  travel_minutes: number | null
  customer_location: string | null
  tutor_products: string | null
  customer_email: string | null
  customer_phone: string | null
  provider_email: string | null
  provider_phone: string | null
  pet: {
    id: string
    name: string
    species: string
    breed: string
    size: string | null
    age_years: number | null
    weight_kg: number | null
  } | null
  payments: { id: string; amount: number | null; status: string | null; payment_date: string | null; created_at: string | null }[]
  review: { id: string; rating: number; comment: string | null; created_at: string | null } | null
  history: AdminBookingHistoryEvent[]
}

export const ADMIN_BOOKINGS_PAGE_SIZE = 20

export const listAdminBookings = async (filters: AdminBookingFilters): Promise<AdminBookingPage> => {
  const response = await api.get('/admin/bookings', {
    params: {
      status: filters.status,
      from: filters.from,
      to: filters.to,
      q: filters.q,
      page: filters.page,
      page_size: ADMIN_BOOKINGS_PAGE_SIZE,
    },
  })
  return response.data.data as AdminBookingPage
}

export const getAdminBooking = async (bookingId: string): Promise<AdminBookingDetail> => {
  const response = await api.get(`/admin/bookings/${bookingId}`)
  return response.data.data as AdminBookingDetail
}
