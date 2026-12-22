import type { TravelFeeMode } from '../utils/travelFee'
import type { AreaStatus } from '../utils/serviceArea'
import { ScheduleWarning } from './request.types'
import { PressableProps, StyleProp, ViewStyle } from "react-native"

export enum BookingStatus {
    PENDING_PAYMENT = 'pending_payment',
    PENDING_CONFIRMATION = 'pending_confirmation',
    CONFIRMED = 'confirmed',
    EN_ROUTE = 'en_route',
    CANCELLED = 'cancelled',
    IN_PROGRESS = 'in_progress',
    COMPLETED = 'completed'
}

export interface Booking {
    id: string
    customer_id: string
    provider_user_id:string
    provider_service_id: string
    pet_id?: string | null
    pet_name?: string | null
    pet_species?: string | null
    pet_breed?: string | null
    pet_size?: string | null
    pet_age_years?: number | null
    pet_notes?: string | null
    scheduled_at: string
    booking_status: BookingStatus
    service_name: string
    provider_name: string
    customer_name:string
    customer_phone?: string | null
    duration_minutes?: number | null
    price: number
    review_id:string
    customer_location: string
    customer_latitude?: number
    customer_longitude?: number
    /** Plano 040: produtos que o tutor vai levar; nulo quando a opção ficou desligada. */
    tutor_products?: string | null
    /** Plano 059: taxa gravada no pedido; ausente em pedidos anteriores. */
    travel_fee_mode?: TravelFeeMode | null
    travel_fee_amount?: number | null
    travel_fee_per_km?: number | null
    travel_round_trip_km?: number | null
    /** Plano 059: serviço + deslocamento gravados; null quando o por km ficou a combinar. */
    total_price?: number | null
    /** Plano 036: só para o profissional, enquanto houver chance de conflito. */
    schedule_warnings?: ScheduleWarning[]
    /** Plano 038: só para o profissional; nulo em pedidos anteriores. */
    area_status?: AreaStatus | null
    created_at: Date
    updated_at: Date
}

export type CreateBookingInput = {
    pet_id: string
    provider_service_id: string
    scheduled_at: string
    customer_location: string
    customer_latitude?: number
    customer_longitude?: number
    brings_own_products?: boolean
    tutor_products?: string
}

export type CreateBookingResponse = {
    success?: boolean
    message: string
    data: {
        created: boolean
        booking: Booking
    }
}

export type BookingCardTypes = {
    service_name?: string
    provider_name?: string
    customer_name?:string
    perspective?:'customer' | 'provider'
    price?: number
    scheduled_at: string
    customer_location: string
    booking_status: BookingStatus
    showChevron?: boolean
    onPress?: () => void
    style?: StyleProp<ViewStyle>
}