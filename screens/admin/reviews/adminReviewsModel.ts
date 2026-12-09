import type { AdminReviewHideReason, AdminReviewNoticeStatus } from '../../../services/adminReviews.service'

/** Textos e regras da seção Avaliações (066, D06). Mesmas regras da API. */

export const HIDE_REASONS: { value: AdminReviewHideReason, label: string, hint: string }[] = [
  { value: 'offensive', label: 'Ofensa', hint: 'Xingamento, ataque pessoal ou discriminação.' },
  { value: 'personal_data', label: 'Dado pessoal', hint: 'Telefone, endereço, documento ou outro dado de alguém.' },
  { value: 'unrelated', label: 'Conteúdo sem relação', hint: 'Sem relação com o atendimento: propaganda, outro serviço ou assunto alheio.' },
]

export const NOTICE_LABEL: Record<AdminReviewNoticeStatus, string> = {
  sent: 'enviado',
  logged: 'registrado sem envio (ambiente local)',
  failed: 'não foi enviado (falha no envio)',
}

export const RATING_FILTERS = [5, 4, 3, 2, 1] as const

export const NOTE_MAX = 500
export const REASON_MIN = 5
export const REASON_MAX = 500

const zone = { timeZone: 'America/Sao_Paulo' } as const

export function formatDay(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', { ...zone, day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Motivo da restauração aparado; erro no campo enquanto não tiver o mínimo (mesma regra da API). */
export function restoreReasonError(value: string) {
  const length = value.trim().length
  if (length === 0) return 'Informe o motivo.'
  if (length < REASON_MIN) return `Descreva o motivo com pelo menos ${REASON_MIN} caracteres.`
  if (length > REASON_MAX) return `O motivo deve ter no máximo ${REASON_MAX} caracteres.`
  return null
}
