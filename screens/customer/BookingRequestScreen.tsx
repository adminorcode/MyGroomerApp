import { ReactNode, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { HomeStackParamList } from '../../navigation/types'
import { useGetProviderServiceById } from '../../hooks/useProviders'
import { usePets } from '../../hooks/usePets'
import { createBooking, getBookingSlots, BookingSlots } from '../../services/booking.service'
import { Booking, BookingStatus, CreateBookingResponse } from '../../types/booking.types'
import { BookingPaymentRow, BookingStatusBadge, BookingSummary, BookingSummaryRow, CheckboxRow, PriceBreakdown, StepFooter, SuccessHero } from '../../design-system/patterns'
import { bookingTravelFee, totalLabel, travelFeeRowValue } from '../../utils/travelFee'
import { MGButton, MGCard, MGEnter, MGErrorState, MGIcon, MGText, MGTextField } from '../../design-system/components'
import BookingFlowScaffold from '../../components/customer/BookingFlowScaffold'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { motion } from '../../design-system/tokens'
import { formatMoney } from '../../utils/formatMoney'
import { getErrorMessage } from '../../utils/error'
import { bookingClock, bookingDateKey, bookingDateLabel } from './bookingSlotsModel'

const slotGoneMessage = 'Este horário não está mais disponível. Escolha outro horário.'
const nextStepMessage = 'O profissional precisa aceitar. Nenhuma cobrança foi feita: o pagamento é feito ao profissional.'
const dateLabelOptions: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }

type Props = {
  navigation: StackNavigationProp<HomeStackParamList, 'BookingRequest'>
  route: RouteProp<HomeStackParamList, 'BookingRequest'>
}

const CAT_MASCOT = require('../../assets/reference/AS-21-mascote-gato.png')

type SentRequest = {
  created: boolean
  message: string
  booking: Booking
}

const detailsRows = (
  providerName: string,
  petName: string,
  serviceName: string,
  scheduledAt: string,
  customerLocation: string,
): BookingSummaryRow[] => {
  const date = bookingDateKey(scheduledAt)
  return [
    { label: 'Profissional', value: providerName },
    { label: 'Pet', value: petName },
    { label: 'Serviço', value: serviceName },
    { label: 'Data', value: bookingDateLabel(date, dateLabelOptions) },
    { label: 'Horário', value: bookingClock(scheduledAt) },
    { label: 'Local', value: customerLocation },
  ]
}

// Plano 040: mesmo limite da API (createBookingSchema).
const TUTOR_PRODUCTS_MAX_LENGTH = 500
const tutorProductsRequired = 'Informe quais produtos você vai fornecer'

const paymentFootnote = 'Sujeito ao pet e ao serviço escolhido. Nenhuma cobrança é feita nesta solicitação: o pagamento é feito ao profissional.'

function AvailabilityNote() {
  const { colors, space, radius } = useMGTheme()

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2], padding: space[3], borderRadius: radius.lg, backgroundColor: colors.feedback.infoSurface }}>
      <MGIcon name="info" size={16} color={colors.feedback.info} />
      <MGText variant="bodySmall" style={{ flex: 1 }}>
        O agendamento dependerá da confirmação de disponibilidade e das regras do profissional.
      </MGText>
    </View>
  )
}

export default function BookingRequestScreen({ navigation, route }: Props) {
  const { colors, space, radius } = useMGTheme()
  const queryClient = useQueryClient()
  const { providerServiceId, petId, scheduledAt } = route.params
  const customerLocation = route.params.customerLocation?.trim() ?? ''
  const service = useGetProviderServiceById(providerServiceId)
  const pets = usePets()
  const pet = pets.data?.find(item => item.id === petId)
  const date = bookingDateKey(scheduledAt)
  const coordinates = route.params.customerLatitude != null && route.params.customerLongitude != null
    ? { latitude: route.params.customerLatitude, longitude: route.params.customerLongitude }
    : null
  const slotsKey = ['booking-request-slots', providerServiceId, petId, date, coordinates?.latitude, coordinates?.longitude] as const
  const slots = useQuery({
    queryKey: slotsKey,
    queryFn: ({ signal }) => getBookingSlots(providerServiceId, petId, date, signal, undefined, coordinates),
    enabled: !!providerServiceId && !!petId && !!service.data,
    retry: false, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false,
  })
  const [sent, setSent] = useState<SentRequest | null>(null)
  const [requestError, setRequestError] = useState('')
  const [sending, setSending] = useState(false)
  const sendingRef = useRef(false)
  // AC-01: a opção começa desligada. Desligada, o texto digitado não é enviado (AC-04).
  const [bringsProducts, setBringsProducts] = useState(false)
  const [tutorProducts, setTutorProducts] = useState('')
  const [productsError, setProductsError] = useState('')

  const loading = service.isLoading || pets.isLoading || slots.isLoading
  const failed = service.isError || pets.isError || slots.isError
  const petMissing = !pets.isLoading && !pets.isError && !pet
  const slotAvailable = !!slots.data && slots.data.slots.includes(scheduledAt)
  const ready = !!service.data && !!pet && slotAvailable && customerLocation.length > 0

  const retry = () => {
    if (service.isError) void service.refetch()
    if (pets.isError || petMissing) void pets.refetch()
    if (slots.isError || !slotAvailable) void slots.refetch()
  }

  const sendRequest = async () => {
    if (sendingRef.current || !ready) return
    const products = tutorProducts.trim()
    // AC-02: com a opção ligada, texto vazio não sai do aparelho.
    if (bringsProducts && !products) {
      setProductsError(tutorProductsRequired)
      return
    }
    sendingRef.current = true
    setSending(true)
    setRequestError('')
    try {
      const response: CreateBookingResponse = await createBooking({
        pet_id: pet.id,
        provider_service_id: providerServiceId,
        scheduled_at: scheduledAt,
        customer_location: customerLocation,
        ...(route.params.customerLatitude != null && route.params.customerLongitude != null
          ? { customer_latitude: route.params.customerLatitude, customer_longitude: route.params.customerLongitude }
          : {}),
        ...(bringsProducts ? { brings_own_products: true, tutor_products: products } : {}),
      })
      setSent({ created: response.data.created, message: response.message, booking: response.data.booking })
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['booking'] })
      void queryClient.invalidateQueries({ queryKey: ['booking-slots'] })
    } catch (error) {
      const message = getErrorMessage(error)
      setRequestError(message)
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        if (message === slotGoneMessage) {
          queryClient.setQueryData<BookingSlots>(slotsKey, cached => cached
            ? { ...cached, slots: cached.slots.filter(iso => iso !== scheduledAt) }
            : cached)
        }
        void slots.refetch()
        void queryClient.invalidateQueries({ queryKey: ['booking-slots'] })
      }
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const flow = (content: ReactNode, footer?: ReactNode) => (
    <BookingFlowScaffold
      testID="booking-request"
      title="Resumo do agendamento"
      onBack={() => navigation.goBack()}
      backDisabled={sending}
      step={{ current: 2, total: 2, label: 'Revisão', nextLabel: 'Último passo' }}
      footer={footer}
    >
      {content}
    </BookingFlowScaffold>
  )

  if (sent) {
    return <RequestSent sent={sent} navigation={navigation} />
  }

  const requestFooter = (disabled: boolean) => (
    <View>
      {sending ? <MGText variant="caption" color="secondary" accessibilityLiveRegion="polite" accessibilityLabel="Enviando solicitação"
        style={{ textAlign: 'center', paddingTop: space[2] }}>
        Enviando solicitação…
      </MGText> : null}
      <StepFooter
        testID="booking-request-footer"
        primaryLabel="Solicitar agendamento"
        onPrimary={() => { void sendRequest() }}
        primaryDisabled={disabled}
        loading={sending}
        onBack={sending ? undefined : () => navigation.goBack()}
        primaryIcon={<MGIcon name="arrow-right" size={20} color={disabled ? colors.state.disabledText : colors.text.inverse} />}
      />
    </View>
  )

  if (loading) {
    return flow(
      <View style={{ gap: space[2], alignItems: 'center', justifyContent: 'center', padding: space[6] }}>
        <ActivityIndicator color={colors.action.primary} accessibilityLabel="Carregando resumo" />
        <MGText>Carregando resumo</MGText>
      </View>,
      requestFooter(true),
    )
  }

  if (failed || petMissing || !service.data) {
    return flow(
      <MGErrorState
        message={petMissing ? 'Não foi possível carregar este pet.' : 'Não foi possível carregar o resumo da solicitação.'}
        onRetry={retry}
      />,
    )
  }

  const blocked = !slotAvailable
  const alertMessage = requestError || (blocked ? slotGoneMessage : '')
  // Sem horário disponível não há preço para mostrar: o resumo fica sem o cartão de valor.
  const shownPrice = slotAvailable && slots.data ? slots.data.price : null
  // Plano 059: serviço, deslocamento e total vêm da API; sem modalidade gravada, só o serviço.
  const feeRow = travelFeeRowValue(slots.data?.travel_fee)
  const paymentRows: BookingPaymentRow[] | undefined = shownPrice != null && feeRow
    ? [
        { label: 'Serviço', value: formatMoney(shownPrice), testID: 'booking-summary-service' },
        { label: 'Deslocamento', value: feeRow.value, detail: feeRow.detail, testID: 'booking-summary-travel' },
      ]
    : undefined
  const shownTotal = feeRow ? slots.data?.total_price ?? null : shownPrice
  return flow(
    <>
      <BookingSummary ticket title="Detalhes do serviço" paymentTitle="Valor do atendimento" rows={detailsRows(
        service.data.provider_name,
        pet?.name ?? '',
        service.data.service_name,
        scheduledAt,
        customerLocation,
      )} {...(shownPrice != null
        ? {
            totalLabel: feeRow ? 'Total estimado' : 'Valor estimado',
            totalValue: totalLabel(shownTotal),
            totalIsText: shownTotal == null,
            paymentRows,
            footnote: paymentFootnote,
          }
        : {})} />
      <MGCard padding={space[4]} testID="tutor-products">
        <CheckboxRow
          testID="tutor-products-option"
          // O cartão já dá 16 px; a linha do CheckboxRow soma mais 12 em cima.
          style={{ marginTop: -space[2] }}
          label="Prefiro que usem meus produtos"
          description="O profissional usa os produtos que você fornecer e pode recusar se não puder trabalhar com eles."
          checked={bringsProducts}
          disabled={sending}
          onChange={next => {
            setBringsProducts(next)
            setProductsError('')
          }}
        >
          <MGTextField
            testID="tutor-products-text"
            label="Quais produtos você vai fornecer"
            placeholder="Ex.: shampoo hipoalergênico e condicionador"
            required
            multiline
            numberOfLines={3}
            maxLength={TUTOR_PRODUCTS_MAX_LENGTH}
            value={tutorProducts}
            editable={!sending}
            onChangeText={text => {
              setTutorProducts(text)
              if (productsError && text.trim()) setProductsError('')
            }}
            error={productsError || undefined}
            helperText={productsError ? undefined : `${tutorProducts.length}/${TUTOR_PRODUCTS_MAX_LENGTH} caracteres`}
          />
        </CheckboxRow>
      </MGCard>
      {alertMessage ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive"
          style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start', padding: space[3], borderRadius: radius.lg, backgroundColor: colors.feedback.errorSurface }}>
          <MGIcon name="circle-alert" size={16} color={colors.feedback.error} />
          <MGText variant="bodySmall" color="error" style={{ flex: 1 }}>{alertMessage}</MGText>
        </View>
      ) : (
        <AvailabilityNote />
      )}
    </>,
    requestFooter(!ready),
  )
}

/**
 * AC-02: "Pedido enviado!" em `SuccessHero`. O voltar do sistema leva aos agendamentos,
 * não de volta ao resumo. Os destinos são os do app: lista de agendamentos e início.
 */
function RequestSent({ sent, navigation }: { sent: SentRequest, navigation: Props['navigation'] }) {
  const { colors, space, radius } = useMGTheme()
  const booking = sent.booking
  const leaving = useRef(false)
  const date = bookingDateKey(booking.scheduled_at)
  const when = `${bookingDateLabel(date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${bookingClock(booking.scheduled_at)}`

  const openBookings = () => {
    leaving.current = true
    navigation.popToTop()
    navigation.getParent()?.navigate('BookingsTab', { screen: 'MyBookings' })
  }
  const openHome = () => {
    leaving.current = true
    navigation.popToTop()
  }

  useEffect(() => navigation.addListener('beforeRemove', event => {
    if (leaving.current) return
    event.preventDefault()
    openBookings()
  }), [navigation])

  useEffect(() => {
    // Foco no título: anúncio no nativo; no web o cabeçalho recebe o foco do teclado.
    AccessibilityInfo.announceForAccessibility('Pedido enviado!')
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const heading = Array.from(document.querySelectorAll('[role="heading"]'))
      .find(node => node.textContent === 'Pedido enviado!') as HTMLElement | undefined
    if (!heading) return
    heading.setAttribute('tabindex', '-1')
    heading.focus()
  }, [])

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface.default }} contentContainerStyle={{ flexGrow: 1 }}>
      <MGEnter duration={motion.success}>
          <SuccessHero
            testID="booking-sent"
            title="Pedido enviado!"
            illustration={booking.pet_species === 'cat' ? CAT_MASCOT : undefined}
            message={`Avisamos você assim que ${booking.provider_name} confirmar o horário.`}
          >
            <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: space[4] }}>
              {sent.created ? null : (
                <MGText variant="bodySmall" color="secondary" accessibilityLabel="Aviso: esta solicitação já foi enviada">
                  Esta solicitação já foi enviada
                </MGText>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <MGText variant="subheading" style={{ flexShrink: 1 }}>{booking.service_name}{booking.pet_name ? ` · ${booking.pet_name}` : ''}</MGText>
                <View accessible accessibilityLabel="Status: Aguardando confirmação">
                  <BookingStatusBadge status={BookingStatus.PENDING_CONFIRMATION} />
                </View>
              </View>
              <View>
                <SentRow icon="calendar-days" label="Data e horário" value={when} />
                <SentRow icon="map-pin" label="Local" value={booking.customer_location} />
                {booking.tutor_products?.trim() ? (
                  <SentRow icon="package" label="Seus produtos" value={booking.tutor_products.trim()} />
                ) : null}
                {/* Plano 059: os valores gravados no pedido, não os da consulta de horários. */}
                <View style={{ paddingTop: space[1], borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
                  <PriceBreakdown
                    testID="booking-sent-price"
                    servicePrice={booking.price}
                    fee={bookingTravelFee(booking)}
                    total={booking.total_price}
                    totalSize="subheading"
                  />
                </View>
              </View>
              <View accessible accessibilityLabel={`Próximo passo: ${nextStepMessage}`}
                style={{ flexDirection: 'row', gap: space[2], padding: space[3], borderRadius: radius.lg, backgroundColor: colors.surface.canvas }}>
                <MGIcon name="info" size={16} color={colors.text.secondary} />
                <MGText variant="bodySmall" color="secondary" style={{ flex: 1 }}>{nextStepMessage}</MGText>
              </View>
              <View style={{ gap: space[1], marginTop: space[2] }}>
                <MGButton label="Ver meus agendamentos" size="lg" onPress={openBookings} />
                <MGButton label="Voltar ao início" variant="tertiary" onPress={openHome} />
              </View>
            </View>
          </SuccessHero>
      </MGEnter>
    </ScrollView>
  )
}

function SentRow({ icon, label, value }: { icon: 'calendar-days' | 'map-pin' | 'package', label: string, value: string }) {
  const { colors, space, radius } = useMGTheme()
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
      <View style={{ width: 32, height: 32, borderRadius: radius.md, backgroundColor: colors.surface.canvas, alignItems: 'center', justifyContent: 'center' }}>
        <MGIcon name={icon} size={16} color={colors.text.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <MGText variant="caption" color="secondary">{label}</MGText>
        <MGText variant="body">{value}</MGText>
      </View>
    </View>
  )
}
