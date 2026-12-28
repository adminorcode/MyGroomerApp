import type { MGBadgeTone, MGIconName } from '../../../design-system/components'
import type { AdminNoticeStatus, AdminUserRole, AdminUserRoutineDay, AdminVerificationStatus } from '../../../services/adminUsers.service'

/** Textos e formatos da seção Usuários (065). */

export const ROLE_LABEL: Record<AdminUserRole, string> = {
  customer: 'Tutor',
  provider: 'Profissional',
}

export const VERIFICATION_LABEL: Record<AdminVerificationStatus, { label: string, tone: MGBadgeTone }> = {
  not_submitted: { label: 'Validação não enviada', tone: 'neutral' },
  pending: { label: 'Validação em análise', tone: 'pending' },
  approved: { label: 'Validação aprovada', tone: 'success' },
  changes_requested: { label: 'Ajustes pedidos', tone: 'warning' },
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending_payment: 'Pagamento pendente',
  pending_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmados',
  en_route: 'Em deslocamento',
  in_progress: 'Em andamento',
  completed: 'Concluídos',
  cancelled: 'Cancelados',
}

/** Ordem da contagem por status no detalhe: abertos primeiro, depois concluídos e cancelados. */
export const BOOKING_STATUS_ORDER = ['pending_payment', 'pending_confirmation', 'confirmed', 'en_route', 'in_progress', 'completed', 'cancelled']

export const OPEN_BOOKING_LABEL: Record<string, string> = {
  pending_payment: 'Pagamento pendente',
  pending_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  en_route: 'Em deslocamento',
  in_progress: 'Em andamento',
}

export const HISTORY_ACTION: Record<string, { label: string, icon: MGIconName }> = {
  'user.account.suspend': { label: 'Conta suspensa', icon: 'ban' },
  'user.account.reactivate': { label: 'Conta reativada', icon: 'shield-check' },
  'user.account.update': { label: 'Dados da conta alterados', icon: 'pencil' },
}

/** Situação do último aviso por e-mail, para compor frases ("Aviso por e-mail …"). */
export const NOTICE_LABEL: Record<AdminNoticeStatus, string> = {
  sent: 'enviado',
  logged: 'registrado sem envio (ambiente local)',
  failed: 'não foi enviado (falha no envio)',
}

const SPECIES: Record<string, string> = { dog: 'Cão', cat: 'Gato', other: 'Outro' }
const SIZES: Record<string, string> = { small: 'pequeno', medium: 'médio', large: 'grande' }
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export const REASON_MIN = 5
export const REASON_MAX = 500

const zone = { timeZone: 'America/Sao_Paulo' } as const

export function formatDay(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', { ...zone, day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatMoment(value: string | null | undefined) {
  if (!value) return 'Sem data'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sem data'
  return `${formatDay(value)} às ${date.toLocaleTimeString('pt-BR', { ...zone, hour: '2-digit', minute: '2-digit' })}`
}

export function petLine(pet: { species: string, breed: string, size: string | null, age_years: number }) {
  const age = pet.age_years === 1 ? '1 ano' : `${pet.age_years} anos`
  const size = pet.size ? `porte ${SIZES[pet.size] ?? pet.size}` : null
  return [SPECIES[pet.species] ?? 'Pet', pet.breed, size, age].filter(Boolean).join(' · ')
}

const hhmm = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

export function routineLine(day: AdminUserRoutineDay) {
  const hours = `${hhmm(day.start_minute)} às ${hhmm(day.end_minute)}`
  const pause = day.break_start_minute !== null && day.break_end_minute !== null
    ? `, pausa ${hhmm(day.break_start_minute)} às ${hhmm(day.break_end_minute)}`
    : ''
  return { day: WEEKDAYS[day.weekday] ?? `Dia ${day.weekday}`, hours: `${hours}${pause}` }
}

/** Motivo aparado; erro no campo enquanto não tiver o mínimo (mesma regra da API). */
export function reasonError(value: string) {
  const length = value.trim().length
  if (length === 0) return 'Informe o motivo.'
  if (length < REASON_MIN) return `Descreva o motivo com pelo menos ${REASON_MIN} caracteres.`
  if (length > REASON_MAX) return `O motivo deve ter no máximo ${REASON_MAX} caracteres.`
  return null
}

/** Rótulos dos campos editáveis (075), para o histórico e o aviso de sucesso. */
export const FIELD_LABEL: Record<string, string> = {
  name: 'nome',
  email: 'e-mail',
  phone_number: 'telefone',
  address: 'endereço',
  role: 'papel',
}

export const NAME_MAX = 160
export const ADDRESS_MAX = 200

/** Lista legível dos campos alterados: "nome, e-mail e telefone". */
export function changedList(fields: string[]) {
  const order = Object.keys(FIELD_LABEL)
  const labels = [...fields]
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(field => FIELD_LABEL[field] ?? field)
  if (labels.length <= 1) return labels.join('')
  return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`
}
