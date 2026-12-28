import { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import type { StackScreenProps } from '@react-navigation/stack'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import {
  MGCard,
  MGDivider,
  MGErrorState,
  MGIcon,
  MGIconButton,
  MGScreen,
  MGText,
} from '../../../design-system/components'
import type { MGIconName } from '../../../design-system/components'
import { BookingStatusBadge } from '../../../design-system/patterns'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import type { AdminBookingsStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import {
  AdminBookingDetail,
  AdminBookingHistoryEvent,
  getAdminBooking,
} from '../../../services/adminBookings.service'
import { petSizeLabel, petSpeciesLabel } from '../../../types/pet.types'
import { getErrorMessage } from '../../../utils/error'
import { formatMoney } from '../../../utils/formatMoney'
import { formatDisplayPhone } from '../../../utils/formatPhone'
import {
  formatAdminDateTime,
  formatMinutes,
  paymentStatusLabel,
  statusLabel,
} from './adminBookingsModel'

type Props = StackScreenProps<AdminBookingsStackParamList, 'AdminBookingDetail'>

/**
 * Épico 060, ticket 064 — detalhe do atendimento para a equipe (AC-03): pet, endereço, valores,
 * histórico de status e avaliação. Só leitura (D10, AC-04): nenhuma ação de cancelar, reagendar
 * ou trocar status.
 */
export default function AdminBookingDetailScreen({ navigation, route }: Props) {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const bookingId = route.params?.bookingId
  const query = useQuery({
    queryKey: ['admin-booking', bookingId],
    queryFn: () => getAdminBooking(bookingId),
    enabled: Boolean(bookingId),
    retry: (count, error) => !(axios.isAxiosError(error) && [400, 404].includes(error.response?.status ?? 0)) && count < 2,
  })

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack()
    else navigation.navigate('AdminBookings', undefined)
  }

  const notFound = axios.isAxiosError(query.error) && [400, 404].includes(query.error.response?.status ?? 0)

  return (
    <MGScreen scrollable contentStyle={{ paddingTop: wide ? space[5] : space[3], gap: space[5] }}>
      <View style={[styles.row, { gap: space[1], marginLeft: -space[2] }]}>
        <MGIconButton
          accessibilityLabel="Voltar para Atendimentos"
          icon={<MGIcon name="chevron-left" size={24} color={colors.text.primary} />}
          onPress={goBack}
          testID="admin-booking-back"
        />
        <View style={styles.shrink}>
          <MGText variant="heading" accessibilityRole="header">Atendimento</MGText>
        </View>
      </View>

      {query.isPending ? (
        <View testID="admin-booking-loading" accessibilityRole="progressbar" accessibilityLabel="Carregando atendimento" style={[styles.center, { gap: space[2], paddingVertical: space[8] }]}>
          <ActivityIndicator size="large" color={colors.action.primary} />
          <MGText variant="body" color="secondary">Carregando atendimento…</MGText>
        </View>
      ) : query.isError || !query.data ? (
        <MGCard testID="admin-booking-error">
          <MGErrorState
            message={notFound ? 'Atendimento não encontrado. Ele pode ter sido removido ou o endereço está incorreto.' : getErrorMessage(query.error)}
            onRetry={notFound ? goBack : () => query.refetch()}
            retryLabel={notFound ? 'Voltar para Atendimentos' : undefined}
          />
        </MGCard>
      ) : (
        <BookingDetail booking={query.data} />
      )}
    </MGScreen>
  )
}

function BookingDetail({ booking }: { booking: AdminBookingDetail }) {
  const { colors, space } = useMGTheme()
  const service = booking.service_name ?? 'Serviço sem nome'
  const duration = formatMinutes(booking.duration_minutes)
  const travel = formatMinutes(booking.travel_minutes)

  return (
    <View testID="admin-booking-detail" style={{ gap: space[5] }}>
      <MGCard>
        <View style={{ gap: space[3] }}>
          <View style={[styles.rowBetween, { gap: space[2] }]}>
            <MGText variant="subheading" style={styles.shrink} testID="admin-booking-service">{service}</MGText>
            <BookingStatusBadge status={booking.booking_status} />
          </View>
          <IconLine icon="calendar-days" testID="admin-booking-when">{formatAdminDateTime(booking.scheduled_at)}</IconLine>
          {duration ? <IconLine icon="clock-3">{`Duração prevista: ${duration}`}</IconLine> : null}
          {travel ? <IconLine icon="navigation">{`Deslocamento estimado: ${travel} (ida)`}</IconLine> : null}
          <View style={[styles.row, { gap: space[2], backgroundColor: colors.surface.band, borderRadius: space[2], padding: space[3] }]} testID="admin-booking-readonly">
            <MGIcon name="info" size={16} color={colors.text.secondary} />
            <MGText variant="bodySmall" color="secondary" style={styles.shrink}>
              Consulta somente leitura. Mudanças no atendimento ficam com o tutor e o profissional.
            </MGText>
          </View>
        </View>
      </MGCard>

      <Section title="Pessoas" testID="admin-booking-people">
        <Person role="Tutor" name={booking.customer_name} email={booking.customer_email} phone={booking.customer_phone} />
        <MGDivider space={0} />
        <Person role="Profissional" name={booking.provider_name} email={booking.provider_email} phone={booking.provider_phone} />
      </Section>

      <Section title="Pet" testID="admin-booking-pet">
        {booking.pet ? (
          <View style={{ gap: space[1] }}>
            <MGText variant="title">{booking.pet.name}</MGText>
            <MGText variant="bodySmall" color="secondary">
              {[
                petSpeciesLabel(booking.pet.species),
                booking.pet.breed,
                booking.pet.size ? `Porte ${petSizeLabel(booking.pet.size).toLowerCase()}` : null,
                booking.pet.age_years == null ? null : booking.pet.age_years === 1 ? '1 ano' : `${booking.pet.age_years} anos`,
                booking.pet.weight_kg == null ? null : `${booking.pet.weight_kg.toLocaleString('pt-BR')} kg`,
              ].filter(Boolean).join(' · ')}
            </MGText>
          </View>
        ) : (
          <MGText variant="body" color="secondary">Pedido sem pet informado.</MGText>
        )}
        {booking.tutor_products ? (
          <View style={{ gap: space[0.5] }}>
            <MGText variant="label">Produtos do tutor</MGText>
            <MGText variant="bodySmall">{booking.tutor_products}</MGText>
          </View>
        ) : null}
      </Section>

      <Section title="Endereço do atendimento" testID="admin-booking-address">
        <IconLine icon="map-pin">{booking.customer_location ?? 'Endereço não informado.'}</IconLine>
      </Section>

      <Section title="Valores" testID="admin-booking-values">
        <View style={[styles.rowBetween, { gap: space[2] }]}>
          <MGText variant="body">Valor do serviço</MGText>
          <MGText variant="title" testID="admin-booking-price">{booking.price == null ? 'Sem valor' : formatMoney(booking.price)}</MGText>
        </View>
        {booking.payments.length === 0 ? (
          <MGText variant="bodySmall" color="secondary">Nenhum pagamento registrado no app.</MGText>
        ) : (
          <View role="list" aria-label="Pagamentos" style={{ gap: space[2] }}>
            {booking.payments.map(payment => (
              <View key={payment.id} role="listitem" style={[styles.rowSpread, { gap: space[2] }]}>
                <MGText variant="bodySmall" color="secondary" style={styles.shrink}>
                  {`Pagamento · ${paymentStatusLabel(payment.status)} · ${formatAdminDateTime(payment.payment_date ?? payment.created_at)}`}
                </MGText>
                <MGText variant="label">{payment.amount == null ? '—' : formatMoney(payment.amount)}</MGText>
              </View>
            ))}
          </View>
        )}
      </Section>

      <Section title="Histórico de status" testID="admin-booking-history">
        <View role="list" aria-label="Histórico de status" style={{ gap: space[3] }}>
          {booking.history.map((event, index) => (
            <View key={`${event.kind}-${event.at}-${index}`} role="listitem" style={[styles.rowTop, { gap: space[3] }]}>
              <View style={[styles.dot, { backgroundColor: index === booking.history.length - 1 ? colors.action.link : colors.border.control, marginTop: space[1.5] }]} />
              <View style={[styles.shrink, { gap: space[0.5] }]}>
                <MGText variant="label">{historyTitle(event)}</MGText>
                <MGText variant="caption" color="secondary">
                  {[formatAdminDateTime(event.at), event.actor_name ? `por ${event.actor_name}` : null].filter(Boolean).join(' · ')}
                </MGText>
                {event.detail ? <MGText variant="bodySmall" color="secondary">{`Motivo: ${event.detail}`}</MGText> : null}
              </View>
            </View>
          ))}
        </View>
        <MGText variant="caption" color="secondary">
          O app guarda o pedido, a recusa, os pagamentos, a conclusão e as trocas feitas pela equipe; as demais mudanças aparecem como a última atualização.
        </MGText>
      </Section>

      <Section title="Avaliação" testID="admin-booking-review">
        {booking.review ? (
          <View style={{ gap: space[1] }}>
            <View style={[styles.row, { gap: space[1] }]} accessibilityLabel={`Nota ${booking.review.rating} de 5`}>
              {[1, 2, 3, 4, 5].map(star => (
                <MGIcon key={star} name="star" size={18} color={star <= booking.review!.rating ? colors.text.primary : colors.border.control} fill={star <= booking.review!.rating ? colors.text.primary : 'none'} />
              ))}
              <MGText variant="label" style={{ marginLeft: space[1] }}>{`${booking.review.rating} de 5`}</MGText>
            </View>
            {booking.review.comment ? <MGText variant="body">{`“${booking.review.comment}”`}</MGText> : null}
            <MGText variant="caption" color="secondary">{`Enviada em ${formatAdminDateTime(booking.review.created_at)}`}</MGText>
          </View>
        ) : (
          <MGText variant="body" color="secondary">Sem avaliação.</MGText>
        )}
      </Section>
    </View>
  )
}

function historyTitle(event: AdminBookingHistoryEvent) {
  switch (event.kind) {
    case 'created': return 'Pedido criado'
    case 'provider_rejected': return 'Recusado pelo profissional'
    case 'payment': return 'Pagamento confirmado'
    case 'admin_status_change':
      return event.from_status
        ? `Equipe mudou de ${statusLabel(event.from_status)} para ${statusLabel(event.status)}`
        : `Equipe mudou para ${statusLabel(event.status)}`
    case 'completed': return 'Atendimento concluído'
    case 'last_update': return `Última atualização · ${statusLabel(event.status)}`
    default: return statusLabel(event.status)
  }
}

function Section({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  const { space } = useMGTheme()
  return (
    <View role="group" aria-label={title} testID={testID} style={{ gap: space[2] }}>
      <MGText variant="title" accessibilityRole="header">{title}</MGText>
      <MGCard>
        <View style={{ gap: space[3] }}>{children}</View>
      </MGCard>
    </View>
  )
}

function IconLine({ icon, children, testID }: { icon: MGIconName; children: string; testID?: string }) {
  const { colors, space } = useMGTheme()
  return (
    <View style={[styles.rowTop, { gap: space[2] }]}>
      <MGIcon name={icon} size={18} color={colors.text.secondary} />
      <MGText variant="body" style={styles.shrink} testID={testID}>{children}</MGText>
    </View>
  )
}

function Person({ role, name, email, phone }: { role: string; name: string | null; email: string | null; phone: string | null }) {
  const { space } = useMGTheme()
  return (
    <View style={{ gap: space[0.5] }}>
      <MGText variant="caption" color="secondary">{role}</MGText>
      <MGText variant="title">{name ?? `${role} removido`}</MGText>
      {email ? <MGText variant="bodySmall" color="secondary">{email}</MGText> : null}
      {phone ? <MGText variant="bodySmall" color="secondary">{formatDisplayPhone(phone)}</MGText> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  rowSpread: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  center: { alignItems: 'center', justifyContent: 'center' },
  shrink: { flexShrink: 1, minWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5 },
})
