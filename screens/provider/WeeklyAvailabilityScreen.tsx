import { useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { MGButton, MGChip, MGEnter, MGIcon, MGText, MGTextField } from '../../design-system/components'
import { StepFooter, WeeklyAvailabilityEditor, WeekdayKey } from '../../design-system/patterns'
import { maskClockInput } from '../../design-system/patterns/WeeklyAvailabilityEditor'
import ProviderSetupShell from './ProviderSetupShell'
import { isClock } from './inputMasks'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { motion } from '../../design-system/tokens'
import {
  useAddManualAppointment,
  useGetWeeklyAvailability,
  useSaveWeeklyAvailability,
} from '../../hooks/useProviders'
import { ProviderServicesStackParamList } from '../../navigation/types'
import { getErrorMessage } from '../../utils/error'
import {
  TravelGap,
  TravelMode,
  WeeklyDraft,
  WEEKDAY_KEYS,
  dayIssues,
  draftFromRoutine,
  routinePayload,
  sameRoutine,
  upcomingMonday,
} from './weeklyAvailabilityModel'

const GAPS: TravelGap[] = [15, 30, 45, 60, 75, 90, 105, 120]

// Plano 036: o meio estima o deslocamento até o tutor; ele só gera aviso de possível conflito no pedido.
const TRAVEL_MODES: { value: TravelMode | null, label: string, hint: string }[] = [
  { value: 'vehicle', label: 'Veículo', hint: 'Carro ou moto: cerca de 25 km/h na cidade, mais 5 minutos para estacionar.' },
  { value: 'public_transport', label: 'Transporte público', hint: 'Ônibus ou metrô: cerca de 15 km/h, mais 10 minutos de espera e caminhada.' },
  { value: null, label: 'Tempo fixo', hint: 'Os avisos usam o tempo entre atendimentos abaixo.' },
]

// Data exibida e digitada em DD/MM/AAAA; a API recebe AAAA-MM-DD (conversão só na borda).
const isoToBrDate = (iso: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso
}

const maskBrDate = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

const brDateToIso = (text: string): string | null => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return null
  const [, day, month, year] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const valid = date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day)
  return valid ? `${year}-${month}-${day}` : null
}

type Props = {
  navigation: StackNavigationProp<ProviderServicesStackParamList, 'WeeklyAvailability'>
  route: RouteProp<ProviderServicesStackParamList, 'WeeklyAvailability'>
}

export default function WeeklyAvailabilityScreen({ navigation, route }: Props) {
  const { colors, space, radius } = useMGTheme()
  const fromProfile = route.params?.origin === 'profile'
  const routine = useGetWeeklyAvailability()
  const save = useSaveWeeklyAvailability()
  const include = useAddManualAppointment()
  const [draft, setDraft] = useState<WeeklyDraft | null>(null)
  const [saved, setSaved] = useState<WeeklyDraft | null>(null)
  const [focus, setFocus] = useState<WeekdayKey>('mon')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [includeDate, setIncludeDate] = useState(() => isoToBrDate(upcomingMonday()))
  const [includeStart, setIncludeStart] = useState('14:00')
  const [includeEnd, setIncludeEnd] = useState('14:30')
  const [includeError, setIncludeError] = useState<string | null>(null)
  const [includeNotice, setIncludeNotice] = useState(false)
  const [reveal, setReveal] = useState(false)
  const dayRef = useRef<View>(null)
  const gapRef = useRef<View>(null)

  useEffect(() => {
    if (routine.data && !draft) {
      const next = draftFromRoutine(routine.data)
      setDraft(next)
      setSaved(next)
    }
  }, [routine.data, draft])

  const waiting = routine.isLoading || (routine.isFetching && !routine.data)
  const persisted = draft && saved ? sameRoutine(draft, saved) : false
  const canInclude = !!saved?.manualFit && persisted && !!brDateToIso(includeDate) && isClock(includeStart) && isClock(includeEnd)

  const publish = async () => {
    if (!draft || save.isPending) return
    const issues = dayIssues(draft)
    const firstDay = WEEKDAY_KEYS.find((key) => issues[key])
    if (firstDay) {
      setReveal(true)
      setSavedNotice(false)
      setFocus(firstDay)
      scrollWhenReady('availability-day-card')
      return
    }
    if (draft.travelGap == null) {
      setReveal(true)
      setSavedNotice(false)
      scrollWhenReady('availability-gap-error')
      return
    }
    setSaveError(null)
    setSavedNotice(false)
    try {
      const result = await save.mutateAsync(routinePayload(draft))
      const next = draftFromRoutine(result.data)
      setDraft(next)
      setSaved(next)
      if (fromProfile) {
        navigation.goBack()
        return
      }
      navigation.navigate('SetupReview')
    } catch (error) {
      setSaveError(getErrorMessage(error))
    }
  }

  const addAppointment = async () => {
    const isoDate = brDateToIso(includeDate)
    if (!canInclude || !isoDate) return
    setIncludeError(null)
    setIncludeNotice(false)
    try {
      await include.mutateAsync({
        starts_at: new Date(`${isoDate}T${includeStart}:00-03:00`).toISOString(),
        ends_at: new Date(`${isoDate}T${includeEnd}:00-03:00`).toISOString(),
      })
      setIncludeNotice(true)
    } catch (error) {
      setIncludeError(getErrorMessage(error))
    }
  }

  const shownIssues = reveal && draft ? rangeIssues(dayIssues(draft)) : undefined

  return (
    <ProviderSetupShell
      testID="weekly-availability"
      title={fromProfile ? 'Horários de atendimento' : 'Seus horários'}
      subtitle="Monte a rotina uma vez. Dá para ajustar depois."
      onBack={() => navigation.goBack()}
      step={fromProfile ? undefined : 'availability'}
      loading={waiting}
      error={!waiting && routine.isError ? getErrorMessage(routine.error) : null}
      onRetry={() => { void routine.refetch() }}
      footer={(
        <StepFooter
          testID="weekly-footer"
          primaryLabel={fromProfile ? 'Salvar' : 'Continuar'}
          primaryIcon={fromProfile ? undefined : <MGIcon name="arrow-right" size={18} color={colors.text.inverse} />}
          onPrimary={() => { void publish() }}
          primaryDisabled={save.isPending || !draft}
          loading={save.isPending}
          backLabel="Voltar ao passo anterior"
          onBack={() => navigation.goBack()}
        />
      )}
    >
      {draft ? (
        <View style={{ gap: space[6] }}>
          <WeeklyAvailabilityEditor
            value={draft.days}
            issues={shownIssues}
            focus={focus}
            onFocus={setFocus}
            anchorRef={dayRef}
            onChange={(days) => {
              setSavedNotice(false)
              setDraft({ ...draft, days })
            }}
          />
          <View style={{ gap: space[3] }} testID="availability-travel-mode">
            <View style={{ gap: space[0.5] }}>
              <MGText variant="label">Como você chega ao tutor</MGText>
              <MGText variant="caption" color="secondary">Pela distância até o endereço, avisamos quando um pedido pode apertar sua agenda.</MGText>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Como você chega ao tutor" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {TRAVEL_MODES.map((option) => {
                const selected = draft.travelMode === option.value
                return (
                  // Base de 160 px: duas opções por linha em 390 px e uma por linha em telas estreitas, sem cortar o rótulo.
                  <View key={option.label} style={{ flexBasis: 160, flexGrow: 1 }}>
                    <MGChip
                      label={option.label}
                      accessibilityLabel={selected ? `${option.label}, selecionado` : option.label}
                      accessibilityRole="radio"
                      variant="choice"
                      fill
                      selected={selected}
                      onPress={() => {
                        setSavedNotice(false)
                        setDraft({ ...draft, travelMode: option.value })
                      }}
                    />
                  </View>
                )
              })}
            </View>
            <MGText variant="caption" color="secondary">
              {TRAVEL_MODES.find(option => option.value === draft.travelMode)?.hint}
            </MGText>
          </View>
          <View style={{ gap: space[3] }}>
            <View style={{ gap: space[0.5] }}>
              <MGText variant="label">Tempo entre atendimentos<MGText variant="label" color="error"> *</MGText></MGText>
              <MGText variant="caption" color="secondary">Inclui o deslocamento até o próximo endereço.</MGText>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Tempo entre atendimentos" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {GAPS.map((gap) => {
                const selected = draft.travelGap === gap
                return (
                  <View key={gap} style={{ flexBasis: '22%', flexGrow: 1 }}>
                    <MGChip
                      label={`${gap} min`}
                      accessibilityLabel={selected ? `${gap} minutos, selecionado` : `${gap} minutos`}
                      accessibilityRole="radio"
                      variant="choice"
                      fill
                      invalid={reveal && draft.travelGap == null}
                      selected={selected}
                      onPress={() => {
                        setSavedNotice(false)
                        setDraft({ ...draft, travelGap: gap })
                      }}
                    />
                  </View>
                )
              })}
            </View>
            {draft.travelGap == null && reveal ? (
              <View ref={gapRef} nativeID="availability-gap-error" collapsable={false}>
                <MGText variant="bodySmall" color="error" accessibilityRole="alert">
                  Escolha de 15 em 15 minutos, até 2 horas.
                </MGText>
              </View>
            ) : (
              <MGText variant="caption" color="secondary">
                {draft.travelGap ? `Entre atendimentos: ${draft.travelGap} minutos.` : 'De 15 em 15 minutos, até 2 horas.'}
              </MGText>
            )}
          </View>
          <View style={{ backgroundColor: colors.surface.default, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.subtle, padding: space[4], gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MGText variant="title">Encaixes fora da rotina</MGText>
                <MGText variant="caption" color="secondary">Permitir encaixe manual</MGText>
              </View>
              <TrackSwitch
                on={draft.manualFit}
                label="Encaixe manual"
                onPress={() => {
                  setSavedNotice(false)
                  setIncludeNotice(false)
                  setDraft({ ...draft, manualFit: !draft.manualFit })
                }}
              />
            </View>
            <MGText variant="bodySmall" color="secondary">
              Atendimentos fora da sua rotina podem ser adicionados manualmente.
            </MGText>
            {!draft.manualFit ? (
              <MGText variant="bodySmall" color="secondary" accessibilityRole="alert">
                Encaixe manual desligado. Horário fora da rotina não entra.
              </MGText>
            ) : !persisted ? (
              <MGText variant="bodySmall" color="secondary">
                Salve a rotina antes de incluir um atendimento.
              </MGText>
            ) : null}
            {draft.manualFit ? (
              <View style={{ gap: space[2] }}>
                <MGTextField
                  compact
                  label="Data do encaixe"
                  value={includeDate}
                  onChangeText={(text) => setIncludeDate(maskBrDate(text))}
                  autoCapitalize="none"
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="DD/MM/AAAA"
                  error={includeDate.length === 10 && !brDateToIso(includeDate) ? 'Data inválida' : undefined}
                  trailing={<MGIcon name="calendar-days" size={16} color={colors.text.secondary} />}
                />
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <MGTextField
                      compact
                      label="Início"
                      accessibilityLabel="Início do encaixe"
                      value={includeStart}
                      onChangeText={(text) => setIncludeStart(maskClockInput(text))}
                      autoCapitalize="none"
                      keyboardType="number-pad"
                      maxLength={5}
                      placeholder="14:00"
                      error={includeStart.length === 5 && !isClock(includeStart) ? 'Hora inválida' : undefined}
                      trailing={<MGIcon name="clock" size={16} color={colors.text.secondary} />}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <MGTextField
                      compact
                      label="Fim"
                      accessibilityLabel="Fim do encaixe"
                      value={includeEnd}
                      onChangeText={(text) => setIncludeEnd(maskClockInput(text))}
                      autoCapitalize="none"
                      keyboardType="number-pad"
                      maxLength={5}
                      placeholder="14:30"
                      error={includeEnd.length === 5 && !isClock(includeEnd) ? 'Hora inválida' : undefined}
                      trailing={<MGIcon name="clock" size={16} color={colors.text.secondary} />}
                    />
                  </View>
                </View>
              </View>
            ) : null}
            <MGButton
              label="Incluir atendimento"
              variant="secondary"
              iconLeft={<MGIcon name="plus" size={18} color={canInclude ? colors.action.link : colors.state.disabledText} />}
              disabled={!canInclude || include.isPending}
              loading={include.isPending}
              onPress={() => { void addAppointment() }}
            />
            {includeError ? (
              <MGText variant="bodySmall" color="error" accessibilityRole="alert">{includeError}</MGText>
            ) : null}
            {includeNotice ? (
              <MGEnter duration={motion.success}>
                <MGText variant="bodySmall" color="success" accessibilityRole="alert">Atendimento incluído.</MGText>
              </MGEnter>
            ) : null}
          </View>
          {saveError ? (
            <MGText variant="bodySmall" color="error" accessibilityRole="alert">{saveError}</MGText>
          ) : null}
          {savedNotice ? (
            <MGEnter duration={motion.success}>
              <MGText variant="bodySmall" color="success" accessibilityRole="alert">Rotina salva.</MGText>
            </MGEnter>
          ) : null}
        </View>
      ) : null}
    </ProviderSetupShell>
  )
}

const DAY_NAMES: Record<WeekdayKey, string> = {
  mon: 'segunda-feira',
  tue: 'terça-feira',
  wed: 'quarta-feira',
  thu: 'quinta-feira',
  fri: 'sexta-feira',
  sat: 'sábado',
  sun: 'domingo',
}

// D-03: a tela fala em faixas; o modelo segue validando o intervalo como antes.
function rangeIssues(issues: Partial<Record<WeekdayKey, string>>): Partial<Record<WeekdayKey, string>> {
  const next: Partial<Record<WeekdayKey, string>> = {}
  for (const [key, message] of Object.entries(issues) as [WeekdayKey, string | undefined][]) {
    if (!message) continue
    const day = DAY_NAMES[key]
    if (message.startsWith('Informe o início e o fim do intervalo')) next[key] = `Complete as duas faixas de ${day}.`
    else if (message.startsWith('Use o intervalo')) next[key] = `Use as faixas de ${day} no formato HH:MM.`
    else if (message.startsWith('O intervalo')) next[key] = `As faixas de ${day} não podem se sobrepor, e cada uma termina depois de começar.`
    else next[key] = message
  }
  return next
}

function scrollWhenReady(id: string, attempts = 12) {
  if (typeof document === 'undefined') return
  const element = document.getElementById(id)
  if (!element) {
    if (attempts > 0) window.setTimeout(() => scrollWhenReady(id, attempts - 1), 50)
    return
  }
  element.style.scrollMarginTop = '16px'
  element.style.scrollMarginBottom = '160px'
  element.scrollIntoView({ behavior: 'smooth', block: 'end' })
}

function TrackSwitch({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors, radius, space } = useMGTheme()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={onPress}
      style={{ minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: 44, height: 24, borderRadius: radius.pill, backgroundColor: on ? colors.text.primary : colors.border.control, justifyContent: 'center' }}>
        <View style={{ width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.surface.default, marginLeft: on ? space[5] + space[0.5] : space[0.5] }} />
      </View>
    </Pressable>
  )
}
