import { BookingStatus } from '../../types/booking.types'
import MGBadge, { MGBadgeTone } from '../components/MGBadge'
import MGIcon, { MGIconName } from '../components/MGIcon'
import { useMGTheme } from '../theme/useMGTheme'

/**
 * v1.1 (plano 056): status com texto e ícone, nunca só cor. "Aguardando confirmação"
 * usa informação (azul) com relógio, como no canvas; confirmado usa sucesso com check.
 */
const CONFIG: Record<BookingStatus, { label: string; tone: MGBadgeTone; icon: MGIconName }> = {
  [BookingStatus.PENDING_PAYMENT]: { label: 'Pagamento pendente', tone: 'warning', icon: 'wallet' },
  [BookingStatus.PENDING_CONFIRMATION]: { label: 'Aguardando confirmação', tone: 'info', icon: 'clock' },
  [BookingStatus.CONFIRMED]: { label: 'Confirmado', tone: 'confirmed', icon: 'check' },
  [BookingStatus.EN_ROUTE]: { label: 'Em deslocamento', tone: 'info', icon: 'navigation' },
  [BookingStatus.IN_PROGRESS]: { label: 'Em andamento', tone: 'info', icon: 'clock-3' },
  [BookingStatus.COMPLETED]: { label: 'Concluído', tone: 'success', icon: 'badge-check' },
  [BookingStatus.CANCELLED]: { label: 'Cancelado', tone: 'neutral', icon: 'ban' },
}

export default function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const { colors } = useMGTheme()
  const config = CONFIG[status]
  if (!config) return <MGBadge label={String(status)} tone="neutral" />
  const color = {
    pending: colors.feedback.warning,
    warning: colors.feedback.warning,
    info: colors.feedback.info,
    confirmed: colors.feedback.success,
    success: colors.feedback.success,
    error: colors.feedback.error,
    neutral: colors.text.primary,
  }[config.tone]
  return <MGBadge label={config.label} tone={config.tone} icon={<MGIcon name={config.icon} size={12} color={color} />} />
}
