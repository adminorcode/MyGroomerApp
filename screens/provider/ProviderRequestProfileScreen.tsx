import { ReactNode, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'
import { RouteProp } from '@react-navigation/core'
import { CompositeNavigationProp } from '@react-navigation/native'
import { StackNavigationProp } from '@react-navigation/stack'
import { ProviderRequestsStackParamList, RootParamList } from '../../navigation/types'
import {
  MGBadge,
  MGBadgeTone,
  MGButton,
  MGCard,
  MGEmptyState,
  MGEnter,
  MGErrorState,
  MGIcon,
  MGText,
  MGTextField,
} from '../../design-system/components'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { useOpenBookingConversation } from '../../hooks/useBooking'
import { useRequestProfile, useSaveAnamnesisNote } from '../../hooks/useRequestProfile'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { motion } from '../../design-system/tokens'
import { layout } from '../../constants/theme'
import PetCareSection from '../../components/pet/PetCareSection'
import { petSizeLabel, petSpeciesLabel } from '../../types/pet.types'
import { formatMoney } from '../../utils/formatMoney'
import { formatWeightLabel } from '../../utils/weight'
import { formatDisplayPhone } from '../../utils/formatPhone'
import { getErrorMessage } from '../../utils/error'
import { requestDateLabel } from './requestsModel'
import { FactGrid, InfoSection, IconLine, PetAvatar, StatusBadge, StatusBadgeConfig, TaskHeader, formatAgeYears } from './providerDetailParts'

type Props = {
  navigation: CompositeNavigationProp<
    StackNavigationProp<ProviderRequestsStackParamList, 'ProviderRequestProfile'>,
    StackNavigationProp<RootParamList>
  >
  route: RouteProp<ProviderRequestsStackParamList, 'ProviderRequestProfile'>
}

// Na ficha, a reserva confirmada é "Aceita" (o grupo da solicitação), como antes.
const STATUS: Record<string, StatusBadgeConfig> = {
  pending_confirmation: { label: 'Pendente', tone: 'info', icon: 'clock-3' },
  confirmed: { label: 'Aceita', tone: 'confirmed', icon: 'check' },
  en_route: { label: 'Em deslocamento', tone: 'info', icon: 'navigation' },
  in_progress: { label: 'Em andamento', tone: 'info', icon: 'navigation' },
  completed: { label: 'Concluído', tone: 'success', icon: 'badge-check' },
  cancelled: { label: 'Cancelado', tone: 'neutral', icon: 'ban' },
}

function shown(value?: string | null) {
  const text = value?.trim()
  return text ? text : 'Não informado'
}

function previousLabel(count: number) {
  if (count <= 0) return 'Primeiro atendimento com você'
  if (count === 1) return '1 atendimento anterior com você'
  return `${count} atendimentos anteriores com você`
}

export default function ProviderRequestProfileScreen({ navigation, route }: Props) {
  const { bookingId } = route.params
  const { colors, space } = useMGTheme()
  const profile = useRequestProfile(bookingId)
  const storedPetPhoto = useAuthorizedImage(
    profile.data?.pet?.photo_id ? `/providers/requests/${bookingId}/pet-photo?v=${profile.data.pet.photo_id}` : null,
  )
  const saveNote = useSaveAnamnesisNote(bookingId)
  const openConversation = useOpenBookingConversation()
  const [draft, setDraft] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [chatError, setChatError] = useState<string | null>(null)

  const frame = (children: ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.surface.canvas }}>
      <View style={{ flex: 1, width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' }}>
        <TaskHeader title="Ficha do atendimento" onBack={() => navigation.goBack()} />
        {children}
      </View>
    </View>
  )

  if (profile.isLoading) {
    return frame(
      <View accessibilityRole="progressbar" accessibilityLabel="Carregando ficha" style={styles.centered}>
        <ActivityIndicator size="large" color={colors.action.primary} />
      </View>,
    )
  }

  if (profile.isError || !profile.data) {
    return frame(
      <View style={[styles.centered, { paddingHorizontal: space[5] }]}>
        <MGErrorState message="Não foi possível carregar a ficha." onRetry={() => { void profile.refetch() }} />
      </View>,
    )
  }

  const data = profile.data
  const pet = data.pet
  const serverNote = data.notes.find(item => item.booking_id === bookingId)?.note ?? ''
  const note = draft ?? serverNote
  const trimmed = note.trim()
  const noteError = !pet
    ? undefined
    : trimmed.length === 0
      ? 'Informe a nota.'
      : trimmed.length > 1000
        ? 'A nota deve ter no máximo 1000 caracteres.'
        : undefined
  const status = STATUS[data.booking.booking_status] ?? { label: data.booking.booking_status, tone: 'neutral' as MGBadgeTone, icon: 'info' as const }
  const petName = pet?.name?.trim() || 'Pet não informado'
  const tutorName = data.customer.name.trim() || 'Tutor não informado'

  const submit = async () => {
    if (!pet || noteError || saveNote.isPending) return
    setSaveError(null)
    setSaved(false)
    try {
      await saveNote.mutateAsync(trimmed)
      setDraft(trimmed)
      setSaved(true)
    } catch (error) {
      setSaveError(getErrorMessage(error))
    }
  }

  const openChat = async () => {
    setChatError(null)
    try {
      const response = await openConversation.mutateAsync(bookingId)
      navigation.navigate('Chat', { conversationId: response.data.id, otherName: data.customer.name })
    } catch (error) {
      setChatError(getErrorMessage(error))
    }
  }

  return frame(
    <KeyboardAwareScrollView
      contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[6], gap: space[2] }}
      enableOnAndroid
      extraScrollHeight={80}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <MGCard padding={space[4]}>
        <View style={[styles.hero, { gap: space[4] }]}>
          <PetAvatar uri={storedPetPhoto ?? pet?.photo_url} name={petName} size={64} />
          <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
            <View style={[styles.heroTitle, { gap: space[2] }]}>
              <MGText variant="subheading" style={{ flex: 1, minWidth: 0 }}>{petName}</MGText>
              <StatusBadge config={status} />
            </View>
            <MGText variant="bodySmall" color="secondary">Tutor: {tutorName}</MGText>
            <IconLine icon="scissors">{data.booking.service_name || 'Serviço'}</IconLine>
            <IconLine icon="calendar-days">{requestDateLabel(data.booking.scheduled_at)}</IconLine>
          </View>
        </View>
      </MGCard>

      <MGButton
        label="Ver agendamento"
        variant="secondary"
        size="sm"
        iconRight={<MGIcon name="chevron-right" size={16} color={colors.action.link} />}
        onPress={() => navigation.navigate('ProviderBookingDetail', { bookingId })}
      />

      <InfoSection title="Pet">
        <MGCard padding={space[4]}>
          {pet ? (
            <FactGrid facts={[
              { label: 'Espécie', value: petSpeciesLabel(pet.species) },
              ...(pet.size ? [{ label: 'Porte', value: petSizeLabel(pet.size) }] : []),
              { label: 'Raça', value: pet.breed.trim() || 'Não informada' },
              { label: 'Idade', value: formatAgeYears(pet.age_years) },
              { label: 'Peso', value: formatWeightLabel(pet.weight_kg) },
            ]} />
          ) : <MGText variant="body" color="secondary">Pet não informado</MGText>}
        </MGCard>
      </InfoSection>

      <View>
        {data.anamnesis ? (
          <InfoSection title="Saúde e cuidados" titleInside>
            <PetCareSection vaccinationStatus={data.anamnesis.vaccination_status} care={data.anamnesis} />
          </InfoSection>
        ) : (
          <View style={{ gap: space[2] }}>
            <InfoSection title="Saúde e cuidados">
              <MGCard padding={space[4]}><MGText variant="body" color="secondary">Pet não informado</MGText></MGCard>
            </InfoSection>
          </View>
        )}
      </View>

      <InfoSection title="Tutor">
        <MGCard padding={space[4]}>
          <FactGrid facts={[
            { label: 'Telefone', value: data.customer.phone_number ? formatDisplayPhone(data.customer.phone_number) : 'Não informado', wide: true },
            { label: 'Endereço', value: shown(data.booking.customer_location), wide: true },
          ]} />
          <MGText variant="bodySmall" color="secondary" style={{ marginTop: space[3] }}>{previousLabel(data.customer.previous_bookings_with_provider)}</MGText>
        </MGCard>
      </InfoSection>

      <InfoSection title="Suas notas">
        <MGCard padding={space[4]}>
          {pet ? (
            <View>
              <MGTextField
                label="Nota"
                accessibilityLabel="Nota"
                value={note}
                onChangeText={(value) => {
                  setDraft(value)
                  setSaved(false)
                  setSaveError(null)
                }}
                multiline
                // O erro aparece depois da primeira edição; Salvar nota fica desabilitado desde o início.
                error={draft === null ? undefined : noteError}
                style={styles.noteInput}
              />
              <MGText variant="caption" color="secondary" style={{ marginBottom: space[2] }}>{`${note.length}/1000`}</MGText>
              {saveError ? (
                <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={{ marginBottom: space[2] }}>{saveError}</MGText>
              ) : null}
              {saved ? (
                <MGEnter duration={motion.success}>
                  <MGText variant="bodySmall" color="success" accessibilityRole="alert" style={{ marginBottom: space[2] }}>Nota salva.</MGText>
                </MGEnter>
              ) : null}
              <MGButton
                label="Salvar nota"
                onPress={() => { void submit() }}
                loading={saveNote.isPending}
                disabled={Boolean(noteError) || saveNote.isPending}
              />
              {data.notes.length === 0 ? (
                <MGEmptyState title="Você ainda não registrou notas deste pet." />
              ) : (
                <View style={{ marginTop: space[3], gap: space[3] }}>
                  {data.notes.map(item => (
                    <View key={item.id} style={{ gap: space[1] }}>
                      <MGText variant="caption" color="secondary">{requestDateLabel(item.created_at)}</MGText>
                      <MGText variant="body">{item.note}</MGText>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : (
            <View style={{ gap: space[2] }}>
              <MGText variant="body">Pet não informado</MGText>
              <MGTextField
                label="Nota"
                accessibilityLabel="Nota"
                value=""
                editable={false}
                helperText="Este agendamento não tem pet para receber a nota."
              />
              <MGButton label="Salvar nota" disabled />
            </View>
          )}
        </MGCard>
      </InfoSection>

      <InfoSection title="Histórico">
        <MGCard padding={space[4]}>
          {!pet ? (
            <MGText variant="body">Pet não informado</MGText>
          ) : data.history.length === 0 ? (
            <MGEmptyState title="Primeiro atendimento deste pet." />
          ) : (
            <View style={{ gap: space[3] }}>
              {data.history.map(item => (
                <View key={item.booking_id} style={{ gap: space[1] }}>
                  <View style={[styles.heroTitle, { gap: space[2] }]}>
                    <MGText variant="body" style={{ flex: 1 }}>{requestDateLabel(item.completed_at)}</MGText>
                    {/* R6: "Você" identifica o próprio atendimento; não é status. */}
                    {item.own ? <MGBadge label="Você" tone="info" /> : null}
                  </View>
                  <MGText variant="body">{item.service_name}</MGText>
                  <MGText variant="bodySmall" color="secondary">{item.provider_name}</MGText>
                  {item.own && item.price != null ? <MGText variant="body" color="support">{formatMoney(item.price)}</MGText> : null}
                </View>
              ))}
            </View>
          )}
        </MGCard>
      </InfoSection>

      {chatError ? (
        <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={{ marginTop: space[2] }}>{chatError}</MGText>
      ) : null}
      <View style={{ marginTop: space[2] }}>
        <MGButton
          label="Mensagens"
          accessibilityLabel={`Mensagens com ${tutorName}`}
          variant="secondary"
          size="lg"
          iconLeft={<MGIcon name="message-circle" size={18} color={colors.action.link} />}
          onPress={() => { void openChat() }}
          loading={openConversation.isPending}
          disabled={openConversation.isPending}
        />
      </View>
      <MGText variant="caption" color="secondary" style={{ marginTop: space[2], textAlign: 'center' }}>
        As informações do pet ajudam você a oferecer um atendimento mais seguro e personalizado.
      </MGText>
    </KeyboardAwareScrollView>,
  )
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'flex-start' },
  heroTitle: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap' },
  noteInput: { minHeight: 120, textAlignVertical: 'top' },
})
