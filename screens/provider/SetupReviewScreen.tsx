import { ReactNode, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { useQuery } from '@tanstack/react-query'
import { MGButton, MGIcon, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { StepFooter, SuccessHero } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { control } from '../../design-system/tokens'
import { useGetProviderMenu, useGetServiceLocation, useGetWeeklyAvailability } from '../../hooks/useProviders'
import { useProviderVerification, useRequestProviderVerification } from '../../hooks/useProviderVerification'
import { ProviderServicesStackParamList } from '../../navigation/types'
import { getProfessionalRegistration } from '../../services/professionalRegistration.service'
import { useAuthStore } from '../../store/authStore'
import { useRegistrationNavigation } from '../../store/registrationNavigation'
import { formatMoney } from '../../utils/formatMoney'
import { getErrorMessage } from '../../utils/error'
import { dayRangesLabel } from '../../design-system/patterns/WeeklyAvailabilityEditor'
import { FEE_OPTIONS } from './serviceLocationModel'
import { areaNames } from '../../utils/serviceArea'
import { draftFromRoutine, WEEKDAY_KEYS } from './weeklyAvailabilityModel'
import ProviderSetupShell from './ProviderSetupShell'
import { IDENTITY_MISSING_MESSAGE, identityDocumentOf } from './professionalRegistrationModel'

const DAY_SHORT: Record<(typeof WEEKDAY_KEYS)[number], string> = {
  mon: 'Seg.',
  tue: 'Ter.',
  wed: 'Qua.',
  thu: 'Qui.',
  fri: 'Sex.',
  sat: 'Sáb.',
  sun: 'Dom.',
}

const FEE_SENTENCE: Record<string, string> = {
  included: 'sem taxa de deslocamento',
}

/** CPF/CNPJ com o meio visível, como no canvas: ***.456.789-** */
function maskedDocument(value: string | undefined) {
  const digits = (value ?? '').replace(/\D/g, '')
  if (digits.length === 11) return `CPF ***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`
  if (digits.length === 14) return `CNPJ **.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-**`
  return null
}

type Props = {
  navigation: StackNavigationProp<ProviderServicesStackParamList, 'SetupReview'>
}

/**
 * Plano 057 (AC-01, AC-02) e 058 (AC-01, AC-06): passo 5 com o resumo, a nota de
 * validação por pessoas reais e "Enviar para validação". O envio grava o pedido
 * (`POST /providers/me/verification-request`) e mostra "Cadastro enviado!".
 */
export default function SetupReviewScreen({ navigation }: Props) {
  const { colors, space, radius } = useMGTheme()
  const userId = useAuthStore((state) => state.user?.id)
  const menu = useGetProviderMenu()
  const location = useGetServiceLocation()
  const routine = useGetWeeklyAvailability()
  const registration = useQuery({
    queryKey: ['professional-registration', userId],
    queryFn: getProfessionalRegistration,
    enabled: Boolean(userId),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const submit = useRequestProviderVerification()
  const verification = useProviderVerification()
  const [sent, setSent] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const waiting = menu.isLoading || location.isLoading || routine.isLoading || registration.isLoading
  const failed = menu.isError || location.isError || routine.isError
  const error = menu.error ?? location.error ?? routine.error

  const leaveSetup = () => useRegistrationNavigation.getState().setUserId(null)

  // Ticket 062 (D11): sem a foto do RG/CNH o envio não avança e diz o que falta. A API repete a regra (409).
  // Quem já está aprovado ou com pedido em análise não é bloqueado: a API devolve a situação atual (idempotente).
  const alreadyDecided = verification.data?.status === 'approved' || verification.data?.status === 'pending'
  const missingIdentity = !alreadyDecided && Boolean(registration.data) && !identityDocumentOf(registration.data!)

  const send = async () => {
    if (submit.isPending) return
    setSubmitError(null)
    if (missingIdentity) {
      setSubmitError(IDENTITY_MISSING_MESSAGE)
      return
    }
    try {
      await submit.mutateAsync()
      leaveSetup()
      setSent(true)
    } catch (caught) {
      setSubmitError(getErrorMessage(caught))
    }
  }

  const goAgenda = () => {
    leaveSetup()
    navigation.getParent()?.navigate('BookingsTab')
  }

  if (sent) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface.canvas }]}>
        <ScrollView contentContainerStyle={styles.sentScroll}>
          <View style={styles.column}>
            <SuccessHero
              testID="setup-sent"
              title="Cadastro enviado!"
              message="Nossa equipe vai revisar seus dados. Você recebe a resposta por e-mail."
            >
              <MGText variant="label" color="secondary">Enquanto isso</MGText>
              <View style={{ borderWidth: 1, borderColor: colors.border.subtle, borderRadius: radius.lg, overflow: 'hidden' }}>
                <NextRow
                  icon="eye"
                  title="Ver como o tutor vai te encontrar"
                  caption="Prévia do seu perfil público"
                  onPress={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'PublicProfilePreview', initial: false })}
                />
                <NextRow icon="scissors" title="Ajustar serviços e preços" onPress={() => navigation.navigate('ServiceMenu')} divider />
                <NextRow
                  icon="clock"
                  title="Revisar horários"
                  onPress={() => navigation.navigate('WeeklyAvailability', { origin: 'profile' })}
                  divider
                />
              </View>
              <MGButton label="Ir para a agenda" size="lg" onPress={goAgenda} />
            </SuccessHero>
          </View>
        </ScrollView>
      </View>
    )
  }

  const types = menu.data?.types ?? []
  const reg = registration.data
  const regDone = reg?.status === 'completed'
  const regTypes = (reg?.professional_type_ids ?? [])
    .map(id => types.find(type => type.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  const regLines = reg && reg.status !== 'not_started'
    ? [
        [reg.name?.trim(), maskedDocument(reg.document)].filter(Boolean).join(' · ') || 'Dados pessoais não informados',
        regTypes.length ? regTypes.join(' · ') : null,
        identityDocumentOf(reg) ? 'Foto do documento enviada' : null,
        regDone ? null : 'Cadastro ainda em rascunho. Conclua antes de enviar.',
      ].filter((line): line is string => Boolean(line))
    : ['Cadastro profissional não encontrado. Conclua o passo 1 antes de enviar.']

  const offers = menu.data?.offers ?? []
  const active = offers.filter(offer => offer.is_active).map(offer => offer.name)
  const inactive = offers.filter(offer => !offer.is_active).map(offer => offer.name)
  const serviceLines = [
    active.length ? `${active.join(', ')} ${active.length === 1 ? 'ativo' : 'ativos'}` : 'Nenhum serviço ativo.',
    inactive.length ? `${inactive.join(', ')} ${inactive.length === 1 ? 'inativo' : 'inativos'}` : null,
  ].filter((line): line is string => Boolean(line))

  const loc = location.data
  const fee = FEE_OPTIONS.find(option => option.id === loc?.travel_fee_mode)
  const feeLabel = loc?.travel_fee_mode === 'per_km' && loc.travel_fee_per_km != null
    ? `${formatMoney(loc.travel_fee_per_km)} por km`
    : loc?.travel_fee_mode === 'fixed' && loc.travel_fee_fixed != null
      ? `deslocamento de ${formatMoney(loc.travel_fee_fixed)}`
      : loc?.travel_fee_mode ? FEE_SENTENCE[loc.travel_fee_mode] ?? fee?.label : 'taxa não informada'
  const included = (loc?.areas ?? []).filter(item => item.mode === 'include')
  const excluded = (loc?.areas ?? []).filter(item => item.mode === 'exclude')
  const radiusOff = loc?.radius_enabled === false
  const reach = radiusOff ? 'Sem raio' : loc?.radius_km != null ? `Até ${loc.radius_km} km` : 'Raio não informado'
  const locationLines = [
    loc?.address?.trim() || 'Endereço não informado',
    `${reach} · ${feeLabel}`,
    ...(included.length ? [`${radiusOff ? 'Atende' : 'Também atende'} ${areaNames(included)}`] : []),
    ...(excluded.length ? [`Não atende ${areaNames(excluded)}`] : []),
  ]

  const draft = routine.data ? draftFromRoutine(routine.data) : null
  const dayLines = draft
    ? WEEKDAY_KEYS.flatMap(key => draft.days[key].enabled ? [`${DAY_SHORT[key]} ${dayRangesLabel(draft.days[key])}`] : [])
    : []
  const scheduleLines = [
    ...(dayLines.length ? dayLines : ['Nenhum dia ligado.']),
    ...(routine.data?.travel_mode === 'vehicle' ? ['Deslocamento estimado de veículo'] : []),
    ...(routine.data?.travel_mode === 'public_transport' ? ['Deslocamento estimado de transporte público'] : []),
    ...(routine.data?.travel_gap_minutes ? [`${routine.data.travel_gap_minutes} min entre atendimentos`] : []),
  ]

  return (
    <ProviderSetupShell
      testID="setup-review"
      title="Tudo pronto?"
      subtitle="Confira antes de enviar para validação."
      onBack={() => navigation.goBack()}
      step="review"
      loading={waiting}
      error={!waiting && failed ? getErrorMessage(error) : null}
      onRetry={() => {
        void menu.refetch()
        void location.refetch()
        void routine.refetch()
        void registration.refetch()
      }}
      footer={(
        <StepFooter
          testID="setup-review-footer"
          primaryLabel="Enviar para validação"
          primaryIcon={<MGIcon name="send" size={18} color={colors.text.inverse} />}
          onPrimary={() => { void send() }}
          loading={submit.isPending}
          primaryDisabled={submit.isPending}
          backLabel="Voltar ao passo anterior"
          onBack={() => navigation.goBack()}
        />
      )}
    >
      <Summary
        title="Cadastro"
        lines={regLines}
        alert={missingIdentity ? 'Falta a foto do RG ou da CNH.' : undefined}
        onEdit={() => navigation.navigate('ProfessionalRegistration')}
      />
      <Summary title="Serviços" lines={serviceLines} onEdit={() => navigation.navigate('ServiceMenu')} />
      <Summary title="Local de atendimento" lines={locationLines} onEdit={() => navigation.navigate('ServiceLocation')} />
      <Summary title="Horários" lines={scheduleLines} onEdit={() => navigation.navigate('WeeklyAvailability')} />
      <View
        testID="validation-note"
        style={{ flexDirection: 'row', gap: space[3], padding: space[4], borderRadius: radius.lg, backgroundColor: colors.surface.band }}
      >
        <MGIcon name="shield-check" size={22} color={colors.text.primary} />
        <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
          <MGText variant="label">A validação é feita por pessoas reais.</MGText>
          <MGText variant="bodySmall" color="secondary">Você recebe a resposta por e-mail.</MGText>
        </View>
      </View>
      {submitError ? (
        <View style={{ flexDirection: 'row', gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.errorSurface }}>
          <MGIcon name="circle-alert" size={18} color={colors.feedback.error} />
          <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={{ flex: 1, minWidth: 0 }}>{submitError}</MGText>
        </View>
      ) : null}
    </ProviderSetupShell>
  )
}

function Summary({ title, lines, alert, onEdit }: { title: string; lines: string[]; alert?: string; onEdit: () => void }) {
  const { colors, space, radius } = useMGTheme()
  return (
    <View style={{ backgroundColor: colors.surface.default, borderWidth: 1, borderColor: colors.border.subtle, borderRadius: radius.lg, padding: space[4], gap: space[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <MGText variant="title" accessibilityRole="header" style={{ flex: 1, minWidth: 0 }}>{title}</MGText>
        <MGButton label="Editar" accessibilityLabel={`Editar ${title.toLowerCase()}`} variant="tertiary" size="sm" fullWidth={false} onPress={onEdit} />
      </View>
      {lines.map((line, index) => (
        <MGText key={`${title}-${index}`} variant="bodySmall" color="secondary">{line}</MGText>
      ))}
      {/* Ticket 062: o que falta para enviar à validação, em destaque no próprio resumo. */}
      {alert ? (
        <View testID="setup-review-missing-identity" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[1] }}>
          <MGIcon name="circle-alert" size={16} color={colors.feedback.warning} />
          <MGText variant="bodySmall" color="warning" style={{ flex: 1, minWidth: 0 }}>{alert}</MGText>
        </View>
      ) : null}
    </View>
  )
}

function NextRow({ icon, title, caption, onPress, divider = false }: {
  icon: MGIconName
  title: string
  caption?: string
  onPress: () => void
  divider?: boolean
}): ReactNode {
  const { colors, space } = useMGTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={caption ? `${title}. ${caption}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.nextRow,
        {
          minHeight: control.touch + space[2],
          paddingHorizontal: space[4],
          paddingVertical: space[2],
          gap: space[3],
          backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
          borderTopWidth: divider ? 1 : 0,
          borderTopColor: colors.border.subtle,
        },
      ]}
    >
      <MGIcon name={icon} size={20} color={colors.text.primary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <MGText variant="title">{title}</MGText>
        {caption ? <MGText variant="caption" color="secondary">{caption}</MGText> : null}
      </View>
      <MGIcon name="chevron-right" size={18} color={colors.action.link} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  sentScroll: { flexGrow: 1 },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center', flexGrow: 1 },
  nextRow: { flexDirection: 'row', alignItems: 'center' },
})
