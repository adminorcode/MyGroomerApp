import type { ReportCategory } from '../../services/reports.service'

/** Textos e regras do formulário de denúncia (067). Mesmos limites da API. */
export const REPORT_CATEGORIES: ReportCategory[] = ['mistreatment', 'safety', 'conduct', 'other']
export const REPORT_DESCRIPTION_MIN = 10
export const REPORT_DESCRIPTION_MAX = 2000
export const REPORT_MAX_PHOTOS = 3

export const REPORT_CATEGORY_LABEL: Record<ReportCategory, { label: string, hint: string }> = {
  mistreatment: { label: 'Maus-tratos', hint: 'Violência, negligência ou sofrimento causado a um animal.' },
  safety: { label: 'Segurança', hint: 'Ameaça, risco à integridade de alguém ou comportamento perigoso.' },
  conduct: { label: 'Conduta', hint: 'Desrespeito, assédio, cobrança indevida ou descumprimento do combinado.' },
  other: { label: 'Outro', hint: 'Algo que não se encaixa nas outras categorias.' },
}

/** Contexto de onde a denúncia sai: o detalhe do atendimento ou o perfil público do profissional. */
export type ReportContext =
  | { kind: 'booking', bookingId: string, counterpartName: string }
  | { kind: 'provider', providerId: string, providerName: string }

export function reportDescriptionError(value: string) {
  const length = value.trim().length
  if (length === 0) return 'Conte o que aconteceu.'
  if (length < REPORT_DESCRIPTION_MIN) return `Conte o que aconteceu com pelo menos ${REPORT_DESCRIPTION_MIN} caracteres.`
  if (length > REPORT_DESCRIPTION_MAX) return `O relato deve ter no máximo ${REPORT_DESCRIPTION_MAX} caracteres.`
  return null
}
