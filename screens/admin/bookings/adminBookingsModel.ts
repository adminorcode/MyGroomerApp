import { BookingStatus } from '../../../types/booking.types'
import type { AdminBookingFilters } from '../../../services/adminBookings.service'

/**
 * Épico 060, ticket 064: regras puras da consulta de atendimentos (máscara de data, período,
 * filtros na URL). Datas digitadas em dd/mm/aaaa; a API recebe AAAA-MM-DD e repete a validação.
 */

export const TIMEZONE = 'America/Sao_Paulo'
/** Mesmos limites da API (`admin-bookings.schemas.ts`). */
export const YEAR_MIN = 2000
export const YEAR_MAX = 2100
export const SEARCH_MAX = 100

/** Rótulos dos status, iguais aos do `BookingStatusBadge`. Ordem do fluxo do atendimento. */
export const STATUS_OPTIONS: { value: BookingStatus; label: string }[] = [
  { value: BookingStatus.PENDING_CONFIRMATION, label: 'Aguardando confirmação' },
  { value: BookingStatus.PENDING_PAYMENT, label: 'Pagamento pendente' },
  { value: BookingStatus.CONFIRMED, label: 'Confirmado' },
  { value: BookingStatus.EN_ROUTE, label: 'Em deslocamento' },
  { value: BookingStatus.IN_PROGRESS, label: 'Em andamento' },
  { value: BookingStatus.COMPLETED, label: 'Concluído' },
  { value: BookingStatus.CANCELLED, label: 'Cancelado' },
]

export function statusLabel(status: string | null | undefined) {
  return STATUS_OPTIONS.find(option => option.value === status)?.label ?? (status || '—')
}

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === 'string' && STATUS_OPTIONS.some(option => option.value === value)
}

/** Só dígitos, até 8, com as barras entrando quando o próximo grupo começa (apagar a barra não trava). */
export function maskBrDate(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

/** Posição do cursor no texto mascarado logo depois do n-ésimo dígito (edição no meio preserva o cursor). */
export function caretAfterDigits(masked: string, digitCount: number) {
  if (digitCount <= 0) return 0
  let seen = 0
  for (let index = 0; index < masked.length; index += 1) {
    if (/\d/.test(masked[index]!)) seen += 1
    if (seen === digitCount) return index + 1
  }
  return masked.length
}

export function countDigits(text: string) {
  return text.replace(/\D/g, '').length
}

function isCalendarDate(year: number, month: number, day: number) {
  if (year < YEAR_MIN || year > YEAR_MAX) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day
}

/** `dd/mm/aaaa` completo e existente → `AAAA-MM-DD`; qualquer outra coisa → null. */
export function brDateToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return null
  const [, day, month, year] = match
  if (!isCalendarDate(Number(year), Number(month), Number(day))) return null
  return `${year}-${month}-${day}`
}

/** `AAAA-MM-DD` válido → `dd/mm/aaaa`; inválido → null. */
export function isoToBrDate(iso: string | undefined | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  if (!match) return null
  const [, year, month, day] = match
  if (!isCalendarDate(Number(year), Number(month), Number(day))) return null
  return `${day}/${month}/${year}`
}

export const DATE_INCOMPLETE = 'Complete a data no formato dd/mm/aaaa.'
export const DATE_INVALID = 'Data inválida. Use uma data real no formato dd/mm/aaaa.'
export const RANGE_INVALID = 'A data final não pode ser anterior à data inicial.'

export type PeriodState = {
  fromIso: string | null
  toIso: string | null
  fromError?: string
  toError?: string
  /** true quando os dois campos podem filtrar (vazios ou datas válidas, fim ≥ início). */
  valid: boolean
}

/**
 * Valida o período digitado. `showIncomplete` liga o aviso de data incompleta (depois de sair do
 * campo); data completa e inexistente mostra o erro na hora. Período inválido não filtra.
 */
export function readPeriod(fromText: string, toText: string, showIncomplete: { from: boolean; to: boolean }): PeriodState {
  const check = (text: string, touched: boolean) => {
    if (!text) return { iso: null, error: undefined, ok: true }
    const iso = brDateToIso(text)
    if (iso) return { iso, error: undefined, ok: true }
    if (text.length < 10) return { iso: null, error: touched ? DATE_INCOMPLETE : undefined, ok: false }
    return { iso: null, error: DATE_INVALID, ok: false }
  }
  const from = check(fromText, showIncomplete.from)
  const to = check(toText, showIncomplete.to)
  let toError = to.error
  let valid = from.ok && to.ok
  if (valid && from.iso && to.iso && to.iso < from.iso) {
    toError = RANGE_INVALID
    valid = false
  }
  return { fromIso: from.iso, toIso: to.iso, fromError: from.error, toError, valid }
}

/** Parâmetros da URL da lista (`/admin/atendimentos?status=&de=&ate=&busca=&pagina=`). */
export type AdminBookingsUrlParams = {
  status?: string
  de?: string
  ate?: string
  busca?: string
  pagina?: string
}

/**
 * URL → filtros enviados à API. Valor inválido na URL (editada à mão) não vai à API:
 * status desconhecido vira "Todos", data inválida ou período invertido não filtram.
 */
export function filtersFromParams(params: AdminBookingsUrlParams | undefined): AdminBookingFilters {
  const status = isBookingStatus(params?.status) ? params!.status as BookingStatus : undefined
  let from = isoToBrDate(params?.de) ? params!.de : undefined
  let to = isoToBrDate(params?.ate) ? params!.ate : undefined
  if (from && to && to < from) {
    from = undefined
    to = undefined
  }
  const q = typeof params?.busca === 'string' ? params.busca.trim().slice(0, SEARCH_MAX) : ''
  const page = Number(params?.pagina)
  return {
    status,
    from,
    to,
    q: q || undefined,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

export function hasActiveFilters(filters: AdminBookingFilters) {
  return Boolean(filters.status || filters.from || filters.to || filters.q)
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
const dateOnly = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric',
})

/** `09/03/2026, 23:30` no horário de Brasília. */
export function formatAdminDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date)
}

export function formatAdminDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateOnly.format(date)
}

export function formatMinutes(value: number | null | undefined) {
  if (value == null) return null
  if (value < 60) return `${value} min`
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`
}

export function countLabel(total: number) {
  if (total === 0) return 'Nenhum atendimento'
  return total === 1 ? '1 atendimento' : `${total.toLocaleString('pt-BR')} atendimentos`
}

const PAYMENT_LABELS: Record<string, string> = {
  pending: 'Pendente',
  success: 'Pago',
  cancelled: 'Cancelado',
  failed: 'Falhou',
  refunded: 'Reembolsado',
}

export function paymentStatusLabel(status: string | null | undefined) {
  return (status && PAYMENT_LABELS[status]) || status || '—'
}
