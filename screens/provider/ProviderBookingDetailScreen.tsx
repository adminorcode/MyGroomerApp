import { AppAlert } from '../../utils/alert'
import { useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { CompositeNavigationProp } from '@react-navigation/native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import {
  ProviderBookingsStackParamList,
  ProviderRequestsStackParamList,
  RootParamList,
} from '../../navigation/types'
import {
  useChangeBookingStatus,
  useGetBookingById,
  useOpenBookingConversation,
} from '../../hooks/useBooking'
import { useRequestProfile } from '../../hooks/useRequestProfile'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { MGButton, MGCard, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import { BookingStatus } from '../../types/booking.types'
import { formatMoney } from '../../utils/formatMoney'
import { formatDisplayPhone } from '../../utils/formatPhone'
import { petSizeLabel, petSpeciesLabel } from '../../types/pet.types'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { layout } from '../../constants/theme'
import PetCareSection from '../../components/pet/PetCareSection'
import RescheduleBookingSheet from './RescheduleBookingSheet'
import ReportAction from '../../components/reports/ReportAction'
import { getErrorMessage } from '../../utils/error'
import { PriceBreakdown, ScheduleConflictNotice } from '../../design-system/patterns'
import { bookingTravelFee } from '../../utils/travelFee'
import { scheduleWarningLines } from './scheduleWarnings'
import { areaNotice } from '../../utils/serviceArea'
import { FactGrid, InfoSection, IconLine, PetAvatar, StatusBadge, TaskHeader, bookingStatusBadge, formatAgeYears } from './providerDetailParts'

type DetailRoute = RouteProp<
  ProviderBookingsStackParamList | ProviderRequestsStackParamList,
  'ProviderBookingDetail'
>
type DetailNav = CompositeNavigationProp<
  StackNavigationProp<ProviderBookingsStackParamList | ProviderRequestsStackParamList, 'ProviderBookingDetail'>,
  StackNavigationProp<RootParamList>
>

type Props = {
  navigation: DetailNav
  route: DetailRoute
}

const timezone = 'America/Sao_Paulo'

/** G08: gancho do loop — âncora no início (Hoje ou data) + hora + fechamento entre parênteses. */
function formatScheduledSummary(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const now = new Date()
  const todayParts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(p => [p.type, p.value]))
  const valueParts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date).map(p => [p.type, p.value]))
  const isToday = todayParts.year === valueParts.year
    && todayParts.month === valueParts.month
    && todayParts.day === valueParts.day
  const time = new Intl.DateTimeFormat('pt-BR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(date)
  const longDate = new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    day: 'numeric',
    month: 'long',
  }).format(date)
  return isToday ? `Hoje, ${time} (${longDate})` : `${longDate}, ${time}`
}

function formatDuration(minutes?: number | null) {
  if (minutes == null || !Number.isFinite(minutes)) return 'Duração não informada'
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours <= 0) return `${mins} min`
  if (mins === 0) return `${hours} h`
  return `${hours} h ${String(mins).padStart(2, '0')}`
}


export default function ProviderBookingDetailScreen({ navigation, route }: Props) {
  const { bookingId } = route.params
  const { colors, space, fonts } = useMGTheme()
  const { data, isLoading, isError, refetch } = useGetBookingById(bookingId)
  // Plano 054: "Saúde e cuidados" vem da ficha; a espera e o erro ficam só nessa seção.
  const profile = useRequestProfile(bookingId)
  // Mesma foto da ficha e do cartão da solicitação (foto guardada tem prioridade).
  const storedPetPhoto = useAuthorizedImage(
    profile.data?.pet?.photo_id ? `/providers/requests/${bookingId}/pet-photo?v=${profile.data.pet.photo_id}` : null,
  )
  const changeStatus = useChangeBookingStatus()
  const openConversation = useOpenBookingConversation()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const frame = (children: React.ReactNode, footer?: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.surface.canvas }}>
      <View style={{ flex: 1, width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' }}>
        <TaskHeader title="Detalhes do agendamento" onBack={() => navigation.goBack()} />
        {children}
      </View>
      {footer ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, backgroundColor: colors.surface.default }}>
          <View style={{ width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', padding: space[4], gap: space[2] }}>{footer}</View>
        </View>
      ) : null}
    </View>
  )

  if (isLoading) {
    return frame(
      <View style={styles.centered} accessibilityRole="progressbar" accessibilityLabel="Carregando detalhes do agendamento">
        <ActivityIndicator size="large" color={colors.action.primary} />
      </View>,
    )
  }

  if (isError || !data) {
    return frame(
      <View style={[styles.centered, { paddingHorizontal: space[5] }]}>
        <MGErrorState message="Não foi possível carregar este agendamento." onRetry={() => { void refetch() }} />
      </View>,
    )
  }

  const petName = data.pet_name?.trim() || 'Pet não informado'
  const tutor = data.customer_name?.trim() || 'Tutor não informado'
  const canRespond = data.booking_status === BookingStatus.PENDING_CONFIRMATION
  const canReschedule = data.booking_status === BookingStatus.PENDING_CONFIRMATION
    || data.booking_status === BookingStatus.CONFIRMED

  const progressAction = data.booking_status === BookingStatus.CONFIRMED
    ? { label: 'Estou a caminho', next: BookingStatus.EN_ROUTE }
    : data.booking_status === BookingStatus.EN_ROUTE
      ? { label: 'Iniciar atendimento', next: BookingStatus.IN_PROGRESS }
      : data.booking_status === BookingStatus.IN_PROGRESS
        ? { label: 'Concluir atendimento', next: BookingStatus.COMPLETED }
        : null

  const runStatus = async (next: BookingStatus) => {
    setActionError(null)
    try {
      await changeStatus.mutateAsync({ bookingId, booking_status: next })
      if (next === BookingStatus.CANCELLED || next === BookingStatus.CONFIRMED) {
        navigation.goBack()
      }
    } catch (error) {
      setActionError(getErrorMessage(error))
    }
  }

  const handleChat = async () => {
    setActionError(null)
    try {
      const response = await openConversation.mutateAsync(bookingId)
      const conversation = response.data
      navigation.navigate('Chat', { conversationId: conversation.id, otherName: data.customer_name })
    } catch (error) {
      setActionError(getErrorMessage(error))
    }
  }

  const serviceLine = [
    data.service_name || 'Serviço',
    data.pet_size ? `porte ${petSizeLabel(data.pet_size).toLowerCase()}` : null,
    formatDuration(data.duration_minutes),
  ].filter(Boolean).join(' · ')

  const careSection = profile.isLoading ? (
    <View style={{ gap: space[2] }}>
      <InfoSection title="Saúde e cuidados">
        <MGCard padding={space[4]}>
          <View accessibilityRole="progressbar" accessibilityLabel="Carregando saúde e cuidados" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ActivityIndicator size="small" color={colors.action.primary} />
            <MGText variant="bodySmall" color="secondary">Carregando saúde e cuidados</MGText>
          </View>
        </MGCard>
      </InfoSection>
    </View>
  ) : profile.isError || !profile.data ? (
    <View style={{ gap: space[2] }}>
      <InfoSection title="Saúde e cuidados">
        <MGCard padding={space[4]}>
          <MGText variant="bodySmall" color="error" accessibilityRole="alert">Não foi possível carregar os cuidados do pet.</MGText>
          <MGButton label="Tentar novamente" variant="tertiary" size="sm" fullWidth={false} onPress={() => { void profile.refetch() }} />
        </MGCard>
      </InfoSection>
    </View>
  ) : profile.data.anamnesis ? (
    <InfoSection title="Saúde e cuidados" titleInside>
      <PetCareSection vaccinationStatus={profile.data.anamnesis.vaccination_status} care={profile.data.anamnesis} />
    </InfoSection>
  ) : (
    <View style={{ gap: space[2] }}>
      <InfoSection title="Saúde e cuidados">
        <MGCard padding={space[4]}><MGText variant="body" color="secondary">Pet não informado</MGText></MGCard>
      </InfoSection>
    </View>
  )

  const footer = (
    <>
      {actionError ? (
        <MGText variant="bodySmall" color="error" accessibilityRole="alert">{actionError}</MGText>
      ) : null}
      {progressAction ? (
        <MGButton
          label={progressAction.label}
          size="lg"
          onPress={() => {
            if (progressAction.next === BookingStatus.COMPLETED) {
              AppAlert.alert(
                'Concluir o atendimento?',
                'Isso encerra o agendamento. Esta ação não pode ser desfeita.',
                [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: progressAction.label, onPress: () => { void runStatus(progressAction.next) } },
                ],
              )
              return
            }
            void runStatus(progressAction.next)
          }}
          loading={changeStatus.isPending}
          disabled={changeStatus.isPending}
        />
      ) : null}
      {canReschedule ? (
        <MGButton
          label="Propor outro horário"
          variant="tertiary"
          iconLeft={<MGIcon name="calendar-days" size={18} color={colors.action.link} />}
          onPress={() => setSheetOpen(true)}
          disabled={changeStatus.isPending}
        />
      ) : null}
      {canRespond ? (
        <View style={[styles.rowActions, { gap: space[3] }]}>
          <MGButton
            label="Recusar"
            accessibilityLabel="Recusar agendamento"
            variant="secondary"
            size="lg"
            fullWidth={false}
            style={styles.halfButton}
            onPress={() => { void runStatus(BookingStatus.CANCELLED) }}
            disabled={changeStatus.isPending}
          />
          <MGButton
            label="Aceitar"
            accessibilityLabel="Aceitar agendamento"
            size="lg"
            fullWidth={false}
            style={styles.halfButton}
            onPress={() => { void runStatus(BookingStatus.CONFIRMED) }}
            loading={changeStatus.isPending}
            disabled={changeStatus.isPending}
          />
        </View>
      ) : null}
    </>
  )
  const area = areaNotice(data.area_status, data.booking_status)
  const hasFooter = Boolean(actionError || progressAction || canReschedule || canRespond)

  return (
    <>
      {frame(
        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[6], gap: space[2] }} showsVerticalScrollIndicator={false}>
          <MGCard padding={space[4]}>
            <View style={[styles.hero, { gap: space[4] }]}>
              <PetAvatar uri={storedPetPhoto ?? profile.data?.pet?.photo_url} name={petName} size={64} />
              <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
                <View style={[styles.heroTitle, { gap: space[2] }]}>
                  <MGText variant="subheading" style={{ flex: 1, minWidth: 0 }}>{petName}</MGText>
                  <StatusBadge config={bookingStatusBadge(data.booking_status)} />
                </View>
                <MGText variant="bodySmall" color="secondary">Tutor: {tutor}</MGText>
                <IconLine icon="scissors">{data.service_name}</IconLine>
                <IconLine icon="calendar-days">{formatScheduledSummary(data.scheduled_at)}</IconLine>
                <IconLine icon="map-pin" secondary>{data.customer_location?.trim() || 'Endereço não informado'}</IconLine>
              </View>
            </View>
          </MGCard>

          {area ? <ScheduleConflictNotice testID="booking-detail-area" title={area.title} lines={[area.line]} /> : null}
          <ScheduleConflictNotice testID="booking-detail-conflict" lines={scheduleWarningLines(data.schedule_warnings)} />

          <InfoSection title="Serviço solicitado">
            <MGCard padding={space[4]}>
              {bookingTravelFee(data) ? (
                // Plano 059: serviço, deslocamento e total gravados no pedido.
                <View style={{ gap: space[2] }}>
                  <MGText variant="body">{serviceLine}</MGText>
                  <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
                    <PriceBreakdown
                      testID="provider-booking-price"
                      servicePrice={data.price}
                      fee={bookingTravelFee(data)}
                      total={data.total_price}
                    />
                  </View>
                </View>
              ) : (
                <View style={[styles.serviceRow, { gap: space[3] }]}>
                  <MGText variant="body" style={{ flex: 1, minWidth: 160 }}>{serviceLine}</MGText>
                  <View accessible accessibilityLabel={`Valor estimado ${formatMoney(data.price)}`} style={{ alignItems: 'flex-end' }}>
                    <MGText variant="caption" color="secondary">Valor estimado</MGText>
                    <MGText style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.support.default, fontVariant: ['tabular-nums'] }}>{formatMoney(data.price)}</MGText>
                  </View>
                </View>
              )}
            </MGCard>
          </InfoSection>

          {data.tutor_products?.trim() ? (
            <InfoSection title="Produtos do tutor">
              <MGCard padding={space[4]}>
                <View testID="booking-detail-tutor-products" style={{ gap: space[2] }}>
                  <IconLine icon="package">{data.tutor_products.trim()}</IconLine>
                  <MGText variant="caption" color="secondary">
                    O tutor prefere que você use estes produtos. Se não puder usá-los, recuse o atendimento.
                  </MGText>
                </View>
              </MGCard>
            </InfoSection>
          ) : null}

          <InfoSection title="Pet">
            <MGCard padding={space[4]}>
              <FactGrid facts={[
                { label: 'Espécie', value: data.pet_species ? petSpeciesLabel(data.pet_species) : 'Não informado' },
                // Plano 074: gato não tem porte.
                ...(data.pet_species === 'cat' ? [] : [{ label: 'Porte', value: data.pet_size ? petSizeLabel(data.pet_size) : 'Não informado' }]),
                { label: 'Raça', value: data.pet_breed?.trim() || 'Não informada' },
                { label: 'Idade', value: formatAgeYears(data.pet_age_years) },
              ]} />
            </MGCard>
          </InfoSection>

          {careSection}

          <InfoSection title="Tutor">
            <MGCard padding={space[4]}>
              <FactGrid facts={[
                { label: 'Telefone', value: data.customer_phone ? formatDisplayPhone(data.customer_phone) : 'Não informado', wide: true },
                { label: 'Endereço', value: data.customer_location?.trim() || 'Não informado', wide: true },
              ]} />
              <View style={{ marginTop: space[3] }}>
                <MGButton
                  label="Falar com tutor"
                  variant="secondary"
                  iconLeft={<MGIcon name="message-circle" size={18} color={colors.action.link} />}
                  onPress={() => { void handleChat() }}
                  loading={openConversation.isPending}
                  disabled={openConversation.isPending || changeStatus.isPending}
                />
              </View>
            </MGCard>
          </InfoSection>

          {/* 067: denunciar o atendimento ou o tutor. */}
          <ReportAction context={{ kind: 'booking', bookingId, counterpartName: tutor }} />
        </ScrollView>,
        hasFooter ? footer : undefined,
      )}

      <RescheduleBookingSheet
        visible={sheetOpen}
        bookingId={bookingId}
        providerServiceId={data.provider_service_id}
        petId={data.pet_id}
        onClose={() => setSheetOpen(false)}
        onSuccess={() => { void refetch() }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'flex-start' },
  heroTitle: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' },
  rowActions: { flexDirection: 'row' },
  halfButton: { flex: 1 },
})
