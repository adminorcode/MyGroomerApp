import { ReactNode, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View, ViewStyle } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { useQuery } from '@tanstack/react-query'
import { HomeStackParamList } from '../../navigation/types'
import { useGetProviderServiceById } from '../../hooks/useProviders'
import { usePets } from '../../hooks/usePets'
import PetPicker from '../../components/customer/PetPicker'
import { MGAvatar, MGButton, MGErrorState, MGIcon, MGIconButton, MGText, MGTextField } from '../../design-system/components'
import { StepFooter, TimeSlotPicker } from '../../design-system/patterns'
import BookingFlowScaffold from '../../components/customer/BookingFlowScaffold'
import { Pet, petSizeLabel } from '../../types/pet.types'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { getBookingSlots } from '../../services/booking.service'
import { formatMoney } from '../../utils/formatMoney'
import { getErrorMessage } from '../../utils/error'
import { useRuntime } from '../../context/RuntimeContext'
import { petUseBlock } from '../../utils/petReadiness'
import { speciesRefusal } from '../../utils/serviceSpecies'
import { addBookingDays, bookingClock, bookingDateLabel, bookingToday } from './bookingSlotsModel'

type Props = {
  navigation: StackNavigationProp<HomeStackParamList, 'BookService'>
  route: RouteProp<HomeStackParamList, 'BookService'>
}

export default function BookServiceScreen({ navigation, route }: Props) {
  const { colors, space, radius, fonts } = useMGTheme()
  const runtime = useRuntime()
  const { providerServiceId, petId: requestedPetId, petStamp } = route.params
  const appliedPetKey = useRef('')
  const carriedLocation = route.params.customerLocation?.trim() ?? ''
  const carriedLatitude = route.params.customerLatitude
  const carriedLongitude = route.params.customerLongitude
  const service = useGetProviderServiceById(providerServiceId)
  const pets = usePets()
  const [location, setLocation] = useState(carriedLocation)
  const [selectedPetId, setSelectedPetId] = useState(requestedPetId)
  const [choosingPet, setChoosingPet] = useState(!requestedPetId)
  const [date, setDate] = useState(bookingToday)
  const [firstDate, setFirstDate] = useState(bookingToday)
  const [selection, setSelection] = useState<{ key: string, iso: string } | null>(null)
  // Plano 074: pet de espécie não atendida não conta como escolhido; a lista reabre com o motivo.
  const refusal = (pet: Pet) => service.data ? speciesRefusal(pet.species, service.data.species) : null
  const selectedPet = pets.data?.find(pet => pet.id === selectedPetId && !refusal(pet))
  const noneServed = !!pets.data?.length && pets.data.every(pet => refusal(pet))
  const selectedBlock = selectedPet ? petUseBlock(selectedPet, runtime.petPhotoRequired) : null
  const key = `${providerServiceId}:${selectedPet?.id ?? ''}:${date}`
  const coordinates = carriedLatitude != null && carriedLongitude != null
    ? { latitude: carriedLatitude, longitude: carriedLongitude }
    : null
  const slots = useQuery({
    queryKey: ['booking-slots', providerServiceId, selectedPet?.id, date, coordinates?.latitude, coordinates?.longitude],
    queryFn: ({ signal }) => getBookingSlots(providerServiceId, selectedPet!.id, date, signal, undefined, coordinates),
    enabled: !!selectedPet && !selectedBlock && !!service.data && !pets.isError,
    retry: false, staleTime: 0, refetchOnMount: 'always',
  })
  const selectedSlot = selection?.key === key && !slots.isFetching && !slots.isError
    && slots.data?.slots.includes(selection.iso) ? selection.iso : undefined

  useEffect(() => {
    if (!requestedPetId) return
    const key = `${requestedPetId}:${petStamp ?? ''}`
    if (appliedPetKey.current === key || pets.isFetching) return
    const pet = pets.data?.find(item => item.id === requestedPetId)
    if (!pet && pets.isLoading) return
    appliedPetKey.current = key
    setSelectedPetId(requestedPetId)
    setSelection(null)
    setChoosingPet(Boolean(!pet || petUseBlock(pet, runtime.petPhotoRequired)))
  }, [requestedPetId, petStamp, pets.data, pets.isFetching, pets.isLoading, runtime.petPhotoRequired])

  const changeDate = (next: string) => {
    setDate(next); setSelection(null)
  }

  const openRequest = () => {
    if (!selectedPet || selectedBlock || !selectedSlot || !location.trim()) return
    navigation.navigate('BookingRequest', {
      providerServiceId,
      petId: selectedPet.id,
      scheduledAt: selectedSlot,
      customerLocation: location.trim(),
      ...(carriedLatitude != null && carriedLongitude != null
        ? { customerLatitude: carriedLatitude, customerLongitude: carriedLongitude }
        : {}),
    })
  }

  const flow = (content: ReactNode, footer?: ReactNode) => (
    <BookingFlowScaffold
      testID="book-service"
      title="Escolha um horário"
      onBack={() => navigation.goBack()}
      step={{ current: 1, total: 2, label: 'Data e horário', nextLabel: 'Revisão a seguir' }}
      footer={footer}
    >
      {content}
    </BookingFlowScaffold>
  )
  if (service.isLoading || service.isError || !service.data) {
    return flow(service.isLoading ? (
      <View style={{ gap: space[2], alignItems: 'center', padding: space[6] }}>
        <ActivityIndicator color={colors.action.primary} accessibilityLabel="Carregando serviço" />
        <MGText>Carregando serviço</MGText>
      </View>
    ) : <MGErrorState message="Não foi possível carregar este serviço." onRetry={() => { void service.refetch() }} />)
  }
  const days = Array.from({ length: DAYS_PER_PAGE }, (_, index) => addBookingDays(firstDate, index))
  const canReview = !!selectedSlot && !!location.trim() && !pets.isError && !!selectedPet && !selectedBlock
  const footer = (
    <View>
      <StepFooter
        testID="book-service-footer"
        primaryLabel="Revisar solicitação"
        onPrimary={openRequest}
        primaryDisabled={!canReview}
        primaryIcon={<MGIcon name="arrow-right" size={20} color={canReview ? colors.text.inverse : colors.state.disabledText} />}
      />
      {selectedSlot ? (
        <MGText variant="caption" color="secondary" accessibilityLiveRegion="polite" style={{ textAlign: 'center', marginTop: -space[3], paddingBottom: space[3] }}>
          {bookingDateLabel(date, { weekday: 'short', day: '2-digit', month: '2-digit' })} às {bookingClock(selectedSlot)} · {selectedPet?.name}
        </MGText>
      ) : null}
    </View>
  )
  return flow(
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          padding: space[3],
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border.subtle,
          backgroundColor: colors.surface.default,
        }}
      >
        <MGAvatar name={service.data.provider_name} kind="person" size={44} tone="teal" />
        <View style={{ gap: space[0.5], flex: 1, minWidth: 0 }}>
          {/* Um só parágrafo (quebra natural) com rótulos acessíveis separados para serviço e profissional. */}
          <MGText variant="title" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>
            <MGText variant="title" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}
              accessibilityLabel={`Serviço: ${service.data.service_name}`}>
              {service.data.service_name}
            </MGText>
            {' · '}
            <MGText variant="title" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}
              accessibilityLabel={`Profissional: ${service.data.provider_name}`}>
              {service.data.provider_name}
            </MGText>
          </MGText>
          <MGText variant="bodySmall" color="secondary" accessibilityLabel={`Pet: ${selectedPet?.name ?? 'Selecione abaixo'}`}>
            {selectedPet ? `Pet: ${selectedPet.name}${selectedPet.size ? ` · porte ${petSizeLabel(selectedPet.size).toLowerCase()}` : ''}` : 'Selecione o pet abaixo para ver os horários.'}
          </MGText>
        </View>
        {selectedPet && !choosingPet ? <MGButton label="Trocar pet" variant="tertiary" size="sm" fullWidth={false}
          onPress={() => setChoosingPet(true)} /> : null}
      </View>
      {choosingPet || !selectedPet || pets.isError ? (
        <PetPicker pets={pets.data} isLoading={pets.isLoading || (pets.isError && pets.isFetching)} isError={pets.isError} selectedPetId={selectedPetId}
          photoRequired={runtime.petPhotoRequired}
          onSelect={petId => { setSelectedPetId(petId); setChoosingPet(false); setSelection(null) }}
          onEdit={petId => navigation.navigate('PetForm', {
            petId,
            providerServiceId,
            customerLocation: carriedLocation || undefined,
            customerLatitude: carriedLatitude,
            customerLongitude: carriedLongitude,
          })}
          onCreate={() => navigation.navigate('PetForm', {
            providerServiceId,
            customerLocation: carriedLocation || undefined,
            customerLatitude: carriedLatitude,
            customerLongitude: carriedLongitude,
          })}
          refusal={refusal}
          onChooseOtherService={() => navigation.popTo('GroomerProfile', {
            providerServiceId,
            customerLocation: carriedLocation || undefined,
            customerLatitude: carriedLatitude,
            customerLongitude: carriedLongitude,
          })}
          onRetry={() => { void pets.refetch() }} />
      ) : null}
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <MGText variant="subheading" style={{ flex: 1 }}>{capitalize(bookingDateLabel(date, { month: 'long', year: 'numeric' }))}</MGText>
          <MGIconButton accessibilityLabel="Dias anteriores" disabled={firstDate <= bookingToday()}
            onPress={() => { const next = addBookingDays(firstDate, -DAYS_PER_PAGE); const first = next < bookingToday() ? bookingToday() : next; setFirstDate(first); changeDate(first) }}
            icon={<MGIcon name="chevron-left" size={20} color={colors.text.primary} />} />
          <MGIconButton accessibilityLabel="Próximos dias"
            onPress={() => { const next = addBookingDays(firstDate, DAYS_PER_PAGE); setFirstDate(next); changeDate(next) }}
            icon={<MGIcon name="chevron-right" size={20} color={colors.text.primary} />} />
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Dia do atendimento" style={{ flexDirection: 'row', gap: space[2] }}>
          {days.map(day => (
            <DayChoice
              key={day}
              day={day}
              selected={day === date}
              onPress={() => changeDate(day)}
            />
          ))}
        </View>
      </View>
      <View style={{ gap: space[3] }}>
        {!selectedPet || pets.isError ? (
          <><MGText variant="caption" caps color="secondary">{SLOTS_TITLE}</MGText><MGText color="secondary">{noneServed ? 'Os horários aparecem quando houver um pet que este serviço atende.' : 'Escolha um pet para consultar os horários.'}</MGText></>
        ) : pets.isFetching && selectedBlock ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ActivityIndicator size="small" color={colors.action.primary} accessibilityLabel="Atualizando o pet" /><MGText>Atualizando o pet…</MGText>
          </View>
        ) : selectedBlock ? (
          <>
            <MGText variant="subheading">Complete o pet</MGText>
            <MGText color="secondary">{selectedBlock}</MGText>
            <MGButton label="Editar pet" variant="secondary" fullWidth={false} onPress={() => navigation.navigate('PetForm', {
              petId: selectedPet.id,
              providerServiceId,
              customerLocation: carriedLocation || undefined,
              customerLatitude: carriedLatitude,
              customerLongitude: carriedLongitude,
            })} />
          </>
        ) : slots.isFetching ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ActivityIndicator size="small" color={colors.action.primary} accessibilityLabel="Buscando horários" /><MGText>Buscando horários…</MGText>
          </View>
        ) : slots.isError ? (
          <MGErrorState message={getErrorMessage(slots.error)} retryLabel="Atualizar horários" onRetry={() => { void slots.refetch() }} />
        ) : slots.data?.slots.length ? (
          <><TimeSlotPicker title={SLOTS_TITLE} slots={slots.data.slots.map(iso => ({ id: iso, label: bookingClock(iso) }))}
            selectedSlotId={selectedSlot} onSelectSlot={iso => setSelection({ key, iso })} />
            <MGText variant="bodySmall" color="secondary">
              Duração: {slots.data.duration_minutes} min · <MGText variant="bodySmall" color="support" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{formatMoney(slots.data.price)}</MGText> para este pet
            </MGText></>
        ) : (
          <View style={{ gap: space[1] }}>
            <MGText variant="caption" caps color="secondary">{SLOTS_TITLE}</MGText>
            <MGText variant="title">Nenhum horário disponível</MGText>
            <MGText color="secondary">Escolha outro dia para este atendimento.</MGText>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start', padding: space[3], borderRadius: radius.lg, backgroundColor: colors.surface.supportSubtle }}>
        <MGIcon name="info" size={16} color={colors.support.strong} />
        <MGText variant="bodySmall" style={{ flex: 1 }}>A disponibilidade é atualizada para o serviço e o pet. A solicitação depende da confirmação do profissional.</MGText>
      </View>
      {carriedLocation ? (
        <View
          accessible
          accessibilityLabel={`Local do atendimento: ${carriedLocation}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            padding: space[3],
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border.subtle,
            backgroundColor: colors.surface.default,
          }}
        >
          <MGIcon name="map-pin" size={18} color={colors.text.primary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <MGText variant="caption" color="secondary">Local do atendimento</MGText>
            <MGText variant="bodySmall" style={{ fontFamily: fonts.semibold, fontWeight: 'normal' }}>{carriedLocation}</MGText>
          </View>
        </View>
      ) : (
        <MGTextField label="Local" value={location} onChangeText={setLocation} autoCapitalize="words" />
      )}
    </>,
    footer,
  )
}

const DAYS_PER_PAGE = 5
const SLOTS_TITLE = 'Horários disponíveis · Brasília'
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** v1.1 (D-04): dia escolhido com fundo branco, borda 2 px `text.primary` e texto 800. */
function DayChoice({ day, selected, onPress }: { day: string, selected: boolean, onPress: () => void }) {
  const { colors, space, radius, fonts, textStyles } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const border = selected ? 2 : 1

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={bookingDateLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}
      accessibilityState={{ selected, checked: selected }}
      aria-selected={selected}
      aria-checked={selected}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [{
        flex: 1,
        minWidth: 0,
        minHeight: 64,
        paddingVertical: space[2] - (border - 1),
        paddingHorizontal: space[1],
        borderRadius: radius.lg,
        borderWidth: border,
        borderColor: selected ? colors.text.primary : colors.border.subtle,
        backgroundColor: pressed && !selected ? colors.surface.canvas : colors.surface.default,
        alignItems: 'center',
        justifyContent: 'center',
      }, focused ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle) : null]}
    >
      <Text style={{
        color: selected ? colors.text.primary : colors.text.secondary,
        fontFamily: selected ? fonts.extrabold : fonts.regular,
        fontSize: textStyles.caption.fontSize,
        lineHeight: textStyles.caption.lineHeight,
      }}>
        {bookingDateLabel(day, { weekday: 'short' }).replace('.', '')}
      </Text>
      <Text style={{
        color: colors.text.primary,
        fontFamily: fonts.display,
        fontSize: textStyles.subheading.fontSize,
        lineHeight: textStyles.subheading.lineHeight,
        fontVariant: ['tabular-nums'],
      }}>
        {bookingDateLabel(day, { day: '2-digit' })}
      </Text>
    </Pressable>
  )
}
