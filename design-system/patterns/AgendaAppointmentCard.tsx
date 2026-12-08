import { Pressable, StyleSheet, View } from 'react-native'
import { Calendar, ChevronRight, MapPin } from 'lucide-react-native'
import { BookingStatus } from '../../types/booking.types'
import { formatMoney } from '../../utils/formatMoney'
import MGAvatar from '../components/MGAvatar'
import MGBadge, { MGBadgeTone } from '../components/MGBadge'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'
import BookingStatusBadge from './BookingStatusBadge'

type IconName = Parameters<typeof MGIcon>[0]['name']

// Status com texto e ícone (R6): a cor não é a única informação.
const AGENDA_STATUS: Partial<Record<BookingStatus, { label: string, tone: MGBadgeTone, icon: IconName }>> = {
  [BookingStatus.PENDING_CONFIRMATION]: { label: 'Pendente', tone: 'info', icon: 'clock-3' },
  [BookingStatus.CONFIRMED]: { label: 'Confirmado', tone: 'confirmed', icon: 'check' },
  [BookingStatus.EN_ROUTE]: { label: 'Em deslocamento', tone: 'info', icon: 'navigation' },
  [BookingStatus.IN_PROGRESS]: { label: 'Em andamento', tone: 'info', icon: 'navigation' },
}

function clock(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function formatScheduledAt(value: string) {
  const date = new Date(value)
  if (isNaN(date.getTime())) return value
  return date.toLocaleString('pt-BR', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export type AgendaAppointmentCardProps = {
  service_name?: string
  provider_name?: string
  customer_name?: string
  perspective?: 'customer' | 'provider'
  price?: number
  scheduled_at: string
  customer_location: string
  booking_status: BookingStatus
  showChevron?: boolean
  onPress?: () => void
  variant?: 'default' | 'groomer'
  pet_name?: string | null
  pet_photo_url?: string | null
  /** Plano 036: há possível conflito na agenda; o detalhe explica o motivo. */
  hasConflict?: boolean
}

export default function AgendaAppointmentCard({
  service_name,
  provider_name,
  customer_name,
  perspective = 'customer',
  price,
  scheduled_at,
  customer_location,
  booking_status,
  showChevron,
  onPress,
  variant = 'default',
  pet_name,
  pet_photo_url,
  hasConflict = false,
}: AgendaAppointmentCardProps) {
  const { colors, space, radius, fonts } = useMGTheme()
  if (variant === 'groomer') {
    const pet = pet_name?.trim() || 'Pet não informado'
    const status = AGENDA_STATUS[booking_status]
    const time = clock(scheduled_at)
    const tutor = customer_name?.trim() || 'Tutor não informado'
    const service = service_name?.trim() || 'Serviço'
    const address = customer_location?.trim() || 'Endereço não informado'
    const statusIcon = status ? (
      <MGIcon name={status.icon} size={12} strokeWidth={2.5} color={status.tone === 'confirmed' ? colors.feedback.success : status.tone === 'pending' ? colors.feedback.warning : colors.feedback.info} />
    ) : null
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${time}, ${pet}, ${status?.label ?? booking_status}, ${service}, ${tutor}${hasConflict ? ', possível conflito na agenda' : ''}`}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [
          styles.card,
          {
            alignItems: 'flex-start',
            backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
            borderColor: colors.border.subtle,
            borderRadius: radius.lg,
            padding: space[3],
            marginBottom: space[2],
            gap: space[3],
            minHeight: 44,
          },
        ]}
      >
        {/* v1.1 (057): coluna de horário em Nunito 800 18/24, números tabulares, texto primário. */}
        <MGText style={{ width: 52, fontSize: 18, lineHeight: 24, fontFamily: fonts.display, color: colors.text.primary, fontVariant: ['tabular-nums'] }}>{time}</MGText>
        <View style={[styles.content, { gap: space[0.5] }]}>
          <View style={[styles.header, { gap: space[2], alignItems: 'flex-start' }]}>
            {pet_photo_url ? <MGAvatar uri={pet_photo_url} name={pet} kind="pet" size={32} /> : null}
            {/* AC-12: nome do pet e serviço quebram linha em vez de reticências. */}
            <MGText variant="title" style={{ flex: 1, flexShrink: 1, fontFamily: fonts.bold }}>{pet} · {service}</MGText>
            {status ? <MGBadge label={status.label} tone={status.tone} icon={statusIcon} /> : <BookingStatusBadge status={booking_status} />}
          </View>
          <MGText variant="bodySmall" color="secondary" numberOfLines={1}>Tutor: {tutor}</MGText>
          <View style={[styles.row, { gap: space[2] }]}>
            <MGIcon name="map-pin" size={16} color={colors.text.secondary} />
            <MGText variant="bodySmall" color="secondary" numberOfLines={2} style={{ flex: 1 }}>{address}</MGText>
          </View>
          {hasConflict ? (
            <View testID="agenda-card-conflict" style={[styles.row, { gap: space[2] }]}>
              <MGIcon name="circle-alert" size={16} color={colors.feedback.warning} />
              <MGText variant="bodySmall" color="warning" style={{ flex: 1, fontFamily: fonts.semibold }}>Possível conflito na agenda</MGText>
            </View>
          ) : null}
        </View>
      </Pressable>
    )
  }
  const partyLine =
    perspective === 'provider'
      ? `para ${customer_name ?? 'tutor'}`
      : `por ${provider_name ?? 'profissional'}`

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface.default,
          borderColor: colors.border.subtle,
          borderRadius: radius.lg,
          padding: space[3],
          marginBottom: space[2],
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.content, { gap: space[1] }]}>
        <View style={[styles.header, { gap: space[2], marginBottom: space[1] }]}>
          <MGText variant="title" numberOfLines={1} style={{ flex: 1 }}>
            {service_name ?? 'Serviço'}
          </MGText>
          <BookingStatusBadge status={booking_status} />
        </View>
        <MGText variant="bodySmall" color="secondary">
          {partyLine}
        </MGText>
        {price != null ? (
          <MGText variant="bodySmall" color="support" style={{ fontFamily: fonts.bold }}>
            {formatMoney(price)}
          </MGText>
        ) : null}
        <View style={[styles.row, { gap: space[2] }]}>
          <Calendar size={16} color={colors.text.secondary} />
          <MGText variant="bodySmall" numberOfLines={1} style={{ flex: 1 }}>
            {formatScheduledAt(scheduled_at)}
          </MGText>
        </View>
        <View style={[styles.row, { gap: space[2] }]}>
          <MapPin size={16} color={colors.text.secondary} />
          <MGText variant="bodySmall" color="secondary" numberOfLines={1} style={{ flex: 1 }}>
            {customer_location}
          </MGText>
        </View>
      </View>
      {showChevron ? <ChevronRight size={20} color={colors.text.secondary} /> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  content: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
})
