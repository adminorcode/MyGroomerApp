import type { PetCareItem, PetVaccinationStatus } from './pet.types'

export type RequestProfile = {
  booking: {
    id: string
    booking_status: string
    scheduled_at: string
    service_name: string
    customer_location: string | null
  }
  customer: {
    name: string
    phone_number: string | null
    previous_bookings_with_provider: number
  }
  pet: {
    id: string
    name: string
    species: string
    breed: string
    size: string | null
    age_years: number
    photo_url: string | null
    photo_id: string | null
    has_stored_photo: boolean
    weight_kg: number | null
  } | null
  /** Plano 054: vacinação e cuidados em itens; `null` quando a reserva não tem pet. */
  anamnesis: {
    vaccination_status: PetVaccinationStatus | null
    nothing_to_report: boolean
    items: PetCareItem[]
  } | null
  notes: {
    id: string
    booking_id: string
    note: string
    created_at: string
  }[]
  history: {
    booking_id: string
    completed_at: string
    service_name: string
    provider_name: string
    own: boolean
    price: number | null
  }[]
}
