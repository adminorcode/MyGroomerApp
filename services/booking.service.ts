import { BookingStatus, CreateBookingInput, CreateBookingResponse } from "../types/booking.types"
import api from "./api"
import type { TravelFeeQuote } from "../utils/travelFee"

export type BookingSlots = {
    slots: string[]
    duration_minutes: number
    price: number
    /** Plano 036: deslocamento estimado de ida (igual à volta) usado no bloco do horário. */
    travel_minutes: number | null
    /** Plano 059: taxa calculada pela API; null sem modalidade gravada. */
    travel_fee?: TravelFeeQuote | null
    /** Plano 059: serviço + deslocamento; null quando o por km ficou a combinar. */
    total_price?: number | null
    timezone: 'America/Sao_Paulo'
}

export type SlotCoordinates = { latitude: number, longitude: number }

export const getBookingSlots = async (
    providerServiceId: string,
    petId: string,
    date: string,
    signal?: AbortSignal,
    rescheduleBookingId?: string,
    coordinates?: SlotCoordinates | null,
) => {
    const response = await api.get('/bookings/slots', {
        params: {
            provider_service_id: providerServiceId,
            pet_id: petId,
            date,
            ...(rescheduleBookingId ? { reschedule_booking_id: rescheduleBookingId } : {}),
            // O deslocamento estimado depende do endereço do atendimento.
            ...(coordinates ? { customer_latitude: coordinates.latitude, customer_longitude: coordinates.longitude } : {}),
        },
        signal,
    })
    return response.data.data as BookingSlots
}


type GetBookingsParams = {
    as?: 'provider'
    status?: BookingStatus
}

export const getBookings = async (params: GetBookingsParams = {}) => {
    const response = await api.get('/bookings', { params })
    return response.data
}

export const createBooking = async (booking: CreateBookingInput): Promise<CreateBookingResponse> => {
    const response = await api.post('/bookings', booking)
    return response.data
}

export const findBookingById = async (bookingId: string) => {
    const response = await api.get(`/bookings/${bookingId}`)
    return response.data
}

export const changeBookingStatus = async (bookingId:string, booking_status:BookingStatus) =>{
    const response = await api.patch(`/bookings/${bookingId}/status`, {booking_status})
    return response.data
}

export const rescheduleBooking = async (bookingId: string, scheduled_at: string) => {
    const response = await api.patch(`/bookings/${bookingId}/schedule`, { scheduled_at })
    return response.data
}

export const openBookingConversation = async (bookingId: string) => {
    const response = await api.post(`/bookings/${bookingId}/conversation`)
    return response.data
}
