import { useEffect, useState } from 'react'
import ProviderSetupIntro from './ProviderSetupIntro'
import { View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { MGButton, MGEmptyState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { ServiceEditorCard, StepFooter } from '../../design-system/patterns'
import ProviderSetupShell from './ProviderSetupShell'
import CatServiceNotice from './CatServiceNotice'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useGetProviderMenu, useGetServiceLocation, useGetWeeklyAvailability, useSaveProviderMenu } from '../../hooks/useProviders'
import { ProviderServicesStackParamList } from '../../navigation/types'
import { formatMoney } from '../../utils/formatMoney'
import { getErrorMessage } from '../../utils/error'
import { useServiceMenuDraft } from './ServiceMenuDraft'
import { useRegistrationNavigation } from '../../store/registrationNavigation'
import {
  DraftOffer,
  menuIssue,
  offerTitle,
  parseMinutes,
  parseMoney,
  toMenuPayload,
  ValueKey,
  visibleKeys,
} from './serviceMenuModel'

type Props = {
  navigation: StackNavigationProp<ProviderServicesStackParamList, 'ServiceMenu'>
  route: RouteProp<ProviderServicesStackParamList, 'ServiceMenu'>
}

function priceLine(offer: DraftOffer) {
  const prices: Partial<Record<ValueKey, string>> = {}
  for (const size of visibleKeys(offer.species)) {
    const parsed = parseMoney(offer.prices[size])
    if (parsed.ok && parsed.value != null) prices[size] = formatMoney(parsed.value)
  }
  return prices
}

function durationsBySize(offer: DraftOffer) {
  const durations: Partial<Record<ValueKey, string>> = {}
  for (const size of visibleKeys(offer.species)) {
    const parsed = parseMinutes(offer.durations[size])
    if (parsed.ok && parsed.value != null) durations[size] = `${parsed.value} min`
  }
  return durations
}

export default function ServiceMenuScreen({ navigation, route }: Props) {
  const { colors, space } = useMGTheme()
  const draft = useServiceMenuDraft()
  const menu = useGetProviderMenu()
  const location = useGetServiceLocation()
  const routine = useGetWeeklyAvailability()
  const save = useSaveProviderMenu()
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const fromProfile = route.params?.origin === 'profile'
  const setupReady = Boolean(location.data?.address?.trim())
    && Boolean(routine.data && Object.values(routine.data.days).some(day => day.enabled))
  const editing = fromProfile || setupReady

  useEffect(() => {
    if (menu.data && !draft.state) draft.load(menu.data)
  }, [menu.data, draft.state, draft.load])

  const deciding = !fromProfile && (location.isLoading || routine.isLoading)
  // Conta recém-criada segue o fluxo de configuração; as demais abrem a aba já como raiz (com a marca),
  // também enquanto a decisão carrega, para a barra não aparecer depois e deslocar o conteúdo.
  const setupFlow = useRegistrationNavigation(state => state.userId) != null
  const waiting = deciding || menu.isLoading || (menu.isFetching && !menu.data) || (!!menu.data && !draft.state && !menu.isError)
  const issue = draft.state
    ? menuIssue(draft.state.offers, new Set(draft.state.types.map(type => type.id)))
    : null

  // Decisão (027): o cardápio exige ao menos um serviço para publicar.
  const empty = !draft.state || draft.state.offers.length === 0

  const publish = async () => {
    if (!draft.state || empty || issue) return
    setSaveError(null)
    setSavedNotice(false)
    try {
      const result = await save.mutateAsync(toMenuPayload(draft.state.offers))
      draft.load(result.data)
      if (fromProfile) {
        navigation.goBack()
        return
      }
      if (editing) {
        setSavedNotice(true)
        return
      }
      navigation.navigate('ServiceLocation')
    } catch (error) {
      setSaveError(getErrorMessage(error))
    }
  }

  const list = (
    <View style={{ gap: space[3] }}>
      <MGButton
        label="Adicionar serviço"
        variant="secondary"
        iconLeft={<MGIcon name="plus" size={18} color={colors.action.link} />}
        onPress={() => navigation.navigate('ServiceOfferEditor', { draftKey: draft.addCustom() })}
        disabled={!draft.state}
      />
      {draft.state ? <CatServiceNotice offers={draft.state.offers} /> : null}
      {issue ? (
        <MGText variant="bodySmall" color="error" accessibilityRole="alert">
          {issue}
        </MGText>
      ) : null}
      {savedNotice ? (
        <MGText variant="bodySmall" color="success" accessibilityRole="alert">Cardápio salvo.</MGText>
      ) : null}
      {saveError ? (
        <MGText variant="bodySmall" color="error" accessibilityRole="alert">
          {saveError}
        </MGText>
      ) : null}
      {draft.state && draft.state.offers.length === 0 && draft.state.suggestions.length === 0 ? (
        <MGEmptyState
          title="Nenhum serviço"
          description="Inclua um serviço com espécies, preço e duração."
        />
      ) : null}
      {draft.state?.offers.map(offer => {
        const title = offerTitle(offer)
        return (
          <ServiceEditorCard
            key={offer.key}
            name={title}
            active={offer.is_active}
            typeLabel={offer.professionalTypeName ?? undefined}
            durations={durationsBySize(offer)}
            prices={priceLine(offer)}
            editLabel={`Editar ${title}`}
            toggleLabel={`${offer.is_active ? 'Desativar' : 'Ativar'} ${title}`}
            onEdit={() => navigation.navigate('ServiceOfferEditor', { draftKey: offer.key })}
            onToggleActive={() => draft.toggleOffer(offer.key)}
          />
        )
      })}
      {draft.state && draft.state.suggestions.length > 0 ? (
        <View style={{ gap: space[3], paddingTop: space[2] }}>
          <MGText variant="subheading">Sugeridos</MGText>
          {draft.state.suggestions.map(suggestion => (
            <ServiceEditorCard
              key={suggestion.service_id}
              name={suggestion.name}
              active={false}
              editText="Incluir"
              editLabel={`Incluir ${suggestion.name}`}
              onEdit={() => navigation.navigate('ServiceOfferEditor', { draftKey: draft.includeSuggestion(suggestion) })}
            />
          ))}
        </View>
      ) : null}
    </View>
  )

  const primaryLabel = editing ? 'Salvar' : 'Continuar'
  const footer = (
    <StepFooter
      testID="service-menu-footer"
      primaryLabel={primaryLabel}
      primaryIcon={editing ? undefined : <MGIcon name="arrow-right" size={18} color={colors.text.inverse} />}
      onPrimary={() => { void publish() }}
      primaryDisabled={!!issue || empty || save.isPending}
      loading={save.isPending}
      backLabel="Voltar ao passo anterior"
      onBack={editing && !fromProfile ? undefined : () => (fromProfile ? navigation.goBack() : navigation.navigate('ProfessionalRegistration'))}
    />
  )

  // Aba Serviços (canvas G-ServiceMenu): título com ilustração, sem faixa de tarefa.
  if (!fromProfile && (editing || (deciding && !setupFlow))) {
    return (
      <MGScreen
        brandBar
        safeArea={false}
        scrollable
        loading={waiting}
        error={!waiting && menu.isError ? getErrorMessage(menu.error) : null}
        onRetry={() => { void menu.refetch() }}
        footer={footer}
      >
        <View style={{ gap: space[3], paddingTop: space[3], width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          <ProviderSetupIntro
            title="Serviços e preços"
            description="Espécies, preço e duração. É isso que o tutor vê ao agendar."
          />
          {list}
        </View>
      </MGScreen>
    )
  }

  return (
    <ProviderSetupShell
      testID="service-menu"
      title={fromProfile ? 'Serviços e preços' : 'Dados do serviço'}
      subtitle="Espécies, preço e duração. É isso que o tutor vê ao agendar."
      onBack={() => (fromProfile ? navigation.goBack() : navigation.navigate('ProfessionalRegistration'))}
      step={fromProfile ? undefined : 'services'}
      loading={waiting}
      error={!waiting && menu.isError ? getErrorMessage(menu.error) : null}
      onRetry={() => { void menu.refetch() }}
      footer={footer}
    >
      {list}
    </ProviderSetupShell>
  )
}
