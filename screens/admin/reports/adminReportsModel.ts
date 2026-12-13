import type { MGBadgeTone, MGIconName } from '../../../design-system/components'
import type { ReportCategory, ReportDecision, ReportPartyRole, ReportStatus } from '../../../services/reports.service'

/** Textos da seção Denúncias (067). Datas e motivo seguem a seção Usuários (065). */
export { formatDay, formatMoment, REASON_MAX, reasonError } from '../users/adminUsersModel'

export const CATEGORY_BADGE: Record<ReportCategory, { label: string, tone: MGBadgeTone }> = {
  mistreatment: { label: 'Maus-tratos', tone: 'error' },
  safety: { label: 'Segurança', tone: 'warning' },
  conduct: { label: 'Conduta', tone: 'info' },
  other: { label: 'Outro', tone: 'neutral' },
}

export const STATUS_LABEL: Record<ReportStatus, { tab: string, badge: string, tone: MGBadgeTone }> = {
  open: { tab: 'Abertas', badge: 'Aberta', tone: 'pending' },
  archived: { tab: 'Arquivadas', badge: 'Arquivada', tone: 'neutral' },
  concluded: { tab: 'Concluídas', badge: 'Concluída', tone: 'success' },
}

export const STATUS_ORDER: ReportStatus[] = ['open', 'archived', 'concluded']

export const PARTY_ROLE_LABEL: Record<ReportPartyRole, string> = {
  customer: 'Tutor',
  provider: 'Profissional',
  admin: 'Equipe',
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending_payment: 'Pagamento pendente',
  pending_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  en_route: 'Em deslocamento',
  in_progress: 'Em andamento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

export const HISTORY_ACTION: Record<string, { label: string, icon: MGIconName }> = {
  'report.abuse.archive': { label: 'Denúncia arquivada', icon: 'file-text' },
  'report.abuse.conclude': { label: 'Denúncia concluída', icon: 'check' },
  'report.abuse.suspend_account': { label: 'Conta denunciada suspensa', icon: 'ban' },
}

export const DECISION_COPY: Record<ReportDecision, {
  title: string
  confirm: string
  done: string
  question: (name: string) => string
  placeholder: string
  helper: string
}> = {
  archive: {
    title: 'Arquivar denúncia',
    confirm: 'Arquivar',
    done: 'Denúncia arquivada.',
    question: () => 'Arquivar esta denúncia? Ela sai da fila de abertas e não pode ser reaberta.',
    placeholder: 'Ex.: relato sem elementos para apurar.',
    helper: 'Fica no histórico da denúncia. Quem denunciou não é avisado.',
  },
  conclude: {
    title: 'Concluir denúncia',
    confirm: 'Concluir',
    done: 'Denúncia concluída.',
    question: () => 'Concluir esta denúncia? Ela sai da fila de abertas e não pode ser reaberta.',
    placeholder: 'Ex.: caso apurado e comunicado às autoridades.',
    helper: 'Fica no histórico da denúncia. Quem denunciou não é avisado.',
  },
  suspend: {
    title: 'Suspender a conta de forma cautelar',
    confirm: 'Suspender',
    done: 'Conta suspensa de forma cautelar.',
    question: name => `Suspender a conta de ${name}? A denúncia continua aberta para a apuração.`,
    placeholder: 'Ex.: suspensão cautelar até a apuração do relato de maus-tratos.',
    helper: 'Vai no e-mail à pessoa (sem citar quem denunciou) e fica no histórico da conta e da denúncia.',
  },
}
