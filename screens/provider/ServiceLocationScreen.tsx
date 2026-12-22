import { useEffect, useRef, useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { MGChip, MGDisclosure, MGDisclosureChevron, MGEnter, MGIcon, MGSwitch, MGText, MGTextField } from '../../design-system/components'
import { AddressMapPlaceholder, AddressPlaceCard, OptionCard, StepFooter } from '../../design-system/patterns'
import ProviderSetupShell from './ProviderSetupShell'
import { moneyDisplay, moneyDraftFromEdit } from './inputMasks'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { motion } from '../../design-system/tokens'
import { useGetServiceLocation, usePreviewServiceLocation, useSaveServiceLocation } from '../../hooks/useProviders'
import { AddressSuggestion, autocompleteServiceLocation, getMapTiles, lookupServicePostalCode, reverseServiceLocation } from '../../services/provider.service'
import CurrentLocationActions from '../../components/customer/CurrentLocationActions'
import { useCurrentPlace } from '../../hooks/useCurrentPlace'
import { FieldOptions, FieldWait } from './FieldMenu'
import ServiceAreaPicker from './ServiceAreaPicker'
import ServiceLocationMap from './ServiceLocationMap'
import { ProviderServicesStackParamList } from '../../navigation/types'
import { getErrorMessage, isRejectedRequest } from '../../utils/error'
import { ServiceAreaItem, areaKey } from '../../utils/serviceArea'
import {
  FEE_OPTIONS,
  LocatedPoint,
  RADIUS_OPTIONS,
  RadiusKm,
  ServiceLocation,
  TravelFeeMode,
  canSaveLocation,
  cepDigits,
  feeAmount,
  feeInput,
  feeNeedsAmount,
  formatCep,
  hasIncludedArea,
  savedFeeValue,
} from './serviceLocationModel'
import { parseMoney } from './serviceMenuModel'

type Props = {
  navigation: StackNavigationProp<ProviderServicesStackParamList, 'ServiceLocation'>
  route: RouteProp<ProviderServicesStackParamList, 'ServiceLocation'>
}

function mapLabel(point: LocatedPoint, radiusKm: RadiusKm | null, radiusEnabled: boolean) {
  const radius = !radiusEnabled ? 'raio desligado' : radiusKm == null ? 'sem raio escolhido' : `raio de ${radiusKm} km`
  return `Mapa do atendimento. ${point.label}. ${radius}.`
}

const FAR_PENDING = 'Adicione ou cancele o lugar distante antes de continuar.'

export default function ServiceLocationScreen({ navigation, route }: Props) {
  const { colors, space } = useMGTheme()
  // Em tela estreita os quatro raios não cabem em uma linha sem cortar o texto.
  const narrow = useWindowDimensions().width < 360
  const fromProfile = route.params?.origin === 'profile'
  const location = useGetServiceLocation()
  const save = useSaveServiceLocation()
  const [address, setAddress] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [complement, setComplement] = useState('')
  const [radiusKm, setRadiusKm] = useState<RadiusKm | null>(null)
  const [radiusEnabled, setRadiusEnabled] = useState(true)
  const [areas, setAreas] = useState<ServiceAreaItem[]>([])
  const [adjusting, setAdjusting] = useState(fromProfile)
  const [cepLeft, setCepLeft] = useState(false)
  const [travelFeeMode, setTravelFeeMode] = useState<TravelFeeMode | null>(null)
  const [travelFeeValue, setTravelFeeValue] = useState('')
  const [hydrated, setHydrated] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [cepError, setCepError] = useState<string | null>(null)
  // A consulta recusou o CEP. Falha de conexão ou do serviço não conta: não prende quem já tem o ponto.
  const [cepRejected, setCepRejected] = useState(false)
  // Endereço do CEP que completou um ponto sem CEP, para o profissional conferir se é o mesmo lugar.
  const [cepAddress, setCepAddress] = useState<string | null>(null)
  const [postalPending, setPostalPending] = useState(false)
  const [tileUrl, setTileUrl] = useState<string | null>(null)
  const [tilesReady, setTilesReady] = useState(false)
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [suggesting, setSuggesting] = useState(false)
  const [picked, setPicked] = useState<LocatedPoint | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [farPending, setFarPending] = useState({ include: false, exclude: false })
  // O ponto veio sem CEP: o CEP digitado completa este endereço, em vez de trocar endereço e ponto.
  const pointWithoutCep = useRef(false)
  const postalTicket = useRef(0)
  const suggestTicket = useRef(0)
  // Sugestões só depois de digitação do usuário; preencher pelo servidor, CEP ou escolha não abre a lista.
  const typedAddress = useRef(false)
  const hideMenu = useRef<ReturnType<typeof setTimeout> | null>(null)
  const place = useCurrentPlace()
  const askedGps = useRef(false)
  const addressRef = useRef('')
  const [movingPin, setMovingPin] = useState(false)
  addressRef.current = address

  useEffect(() => {
    let active = true
    void getMapTiles()
      .then(result => { if (active) setTileUrl(result.data.url) })
      .catch(() => { if (active) setTileUrl(null) })
      .finally(() => { if (active) setTilesReady(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!location.data || hydrated) return
    typedAddress.current = false
    setAddress(location.data.address ?? '')
    setPostalCode(formatCep(location.data.postal_code ?? ''))
    const savedPoint = pointFrom(location.data)
    if (savedPoint && location.data.address && !location.data.postal_code) {
      pointWithoutCep.current = true
      setPicked({ ...savedPoint, label: location.data.address.trim() })
    }
    setComplement(location.data.complement ?? '')
    setRadiusKm(location.data.radius_km)
    setRadiusEnabled(location.data.radius_enabled !== false)
    setAreas(location.data.areas ?? [])
    if (location.data.radius_enabled === false || location.data.areas?.length) setAdjusting(true)
    setTravelFeeMode(location.data.travel_fee_mode)
    setTravelFeeValue(feeInput(savedFeeValue(location.data)))
    setHydrated(true)
  }, [location.data, hydrated])

  const addressReady = address.trim().length >= 3
  const postalReady = cepDigits(postalCode).length === 8
  const serverPoint = pointFrom(location.data)
  const fieldsMatchServer = Boolean(
    location.data
    && address.trim() === (location.data.address ?? '').trim()
    && cepDigits(postalCode) === (location.data.postal_code ?? ''),
  )
  const preview = usePreviewServiceLocation(
    address.trim(),
    cepDigits(postalCode),
    addressReady && postalReady && !fieldsMatchServer && !postalPending && picked?.label !== address.trim(),
  )
  const pickedPoint = picked && picked.label === address.trim() ? picked : null
  const point = pickedPoint ?? preview.data ?? (fieldsMatchServer && !preview.isError ? serverPoint : null)
  const locateError = !postalPending && addressReady && postalReady && preview.isError
    ? getErrorMessage(preview.error)
    : null
  const ready = !postalPending && !cepRejected && canSaveLocation({
    address,
    postalCode,
    radiusEnabled,
    radiusKm,
    areas,
    travelFeeMode,
    travelFeeValue,
    located: point != null,
  })
  const feeParsed = parseMoney(travelFeeValue)
  const feeInvalid = feeNeedsAmount(travelFeeMode) && travelFeeValue.trim() !== '' && (!feeParsed.ok || feeParsed.value == null)
  const cepCount = cepDigits(postalCode).length
  const cepMessage = cepError ?? (cepLeft && cepCount > 0 && cepCount < 8 ? 'CEP incompleto. Informe os oito dígitos.' : null)
  const shownRadius = radiusEnabled ? radiusKm : null
  const missingArea = !radiusEnabled && !hasIncludedArea(areas)
  const includedCount = areas.filter(item => item.mode === 'include').length
  const excludedCount = areas.length - includedCount
  const adjustSummary = [
    radiusEnabled ? null : 'raio desligado',
    includedCount ? `${includedCount} ${includedCount === 1 ? 'incluído' : 'incluídos'}` : null,
    excludedCount ? `${excludedCount} ${excludedCount === 1 ? 'excluído' : 'excluídos'}` : null,
  ].filter(Boolean).join(' · ')
  const waiting = location.isLoading || (location.isFetching && !location.data) || (!!location.data && !hydrated && !location.isError)

  const changeAddress = (value: string) => {
    suggestTicket.current += 1
    typedAddress.current = true
    pointWithoutCep.current = false
    setCepAddress(null)
    setAddress(value)
    setPicked(null)
    setSavedNotice(false)
    setSuggestions([])
  }

  useEffect(() => {
    const ticket = suggestTicket.current + 1
    suggestTicket.current = ticket
    if (!typedAddress.current) {
      setSuggestions([])
      setSuggesting(false)
      return
    }
    const text = address.trim()
    if (text.length < 3) {
      setSuggestions([])
      setSuggesting(false)
      return
    }
    setSuggesting(true)
    const handle = setTimeout(() => {
      void autocompleteServiceLocation(text)
        .then(result => {
          if (suggestTicket.current !== ticket) return
          setSuggestions(result.data)
        })
        .catch(() => {
          if (suggestTicket.current === ticket) setSuggestions([])
        })
        .finally(() => {
          if (suggestTicket.current === ticket) setSuggesting(false)
        })
    }, 300)
    return () => clearTimeout(handle)
  }, [address])

  const movePin = (latitude: number, longitude: number) => {
    setMovingPin(true)
    setSaveError(null)
    void reverseServiceLocation(latitude, longitude)
      .then(result => chooseSuggestion(result.data))
      .catch(error => setSaveError(getErrorMessage(error)))
      .finally(() => setMovingPin(false))
  }

  const chooseSuggestion = (item: AddressSuggestion) => {
    if (hideMenu.current) clearTimeout(hideMenu.current)
    typedAddress.current = false
    suggestTicket.current += 1
    setSuggestions([])
    setAddress(item.address)
    setPicked({ latitude: item.latitude, longitude: item.longitude, label: item.address.trim() })
    // Sem CEP na sugestão, o CEP anterior é de outro endereço.
    postalTicket.current += 1
    setPostalPending(false)
    pointWithoutCep.current = !item.postal_code
    setPostalCode(formatCep(item.postal_code ?? ''))
    setCepError(null)
    setCepRejected(false)
    setCepAddress(null)
    setSavedNotice(false)
  }

  useEffect(() => {
    if (!hydrated || askedGps.current) return
    askedGps.current = true
    if (addressRef.current.trim() || pointFrom(location.data)) return
    void place.capture().then(found => {
      if (!found || addressRef.current.trim()) return
      chooseSuggestion(found)
    })
  }, [hydrated, location.data, place])

  const dismissMenu = () => {
    if (hideMenu.current) clearTimeout(hideMenu.current)
    suggestTicket.current += 1
    setSuggestions([])
    setSuggesting(false)
  }

  const closeMenuSoon = () => {
    if (hideMenu.current) clearTimeout(hideMenu.current)
    hideMenu.current = setTimeout(dismissMenu, 250)
  }

  const changePostalCode = (value: string) => {
    const formatted = formatCep(value)
    setPostalCode(formatted)
    setSavedNotice(false)
    setCepError(null)
    setCepRejected(false)
    setCepAddress(null)
    const digits = cepDigits(formatted)
    if (digits.length !== 8) {
      postalTicket.current += 1
      setPostalPending(false)
      return
    }
    const ticket = postalTicket.current + 1
    postalTicket.current = ticket
    setPostalPending(true)
    void lookupServicePostalCode(digits)
      .then(result => {
        if (postalTicket.current !== ticket) return
        if (pointWithoutCep.current) {
          setCepAddress(result.data.address)
          return
        }
        typedAddress.current = false
        suggestTicket.current += 1
        setSuggestions([])
        setPicked(null)
        setAddress(result.data.address)
        setCepError(null)
      })
      .catch(error => {
        if (postalTicket.current !== ticket) return
        setCepError(getErrorMessage(error))
        setCepRejected(isRejectedRequest(error))
      })
      .finally(() => {
        if (postalTicket.current === ticket) setPostalPending(false)
      })
  }

  const changePending = (mode: ServiceAreaItem['mode'], pending: boolean) => {
    setFarPending(current => ({ ...current, [mode]: pending }))
    if (!pending) setSaveError(current => current === FAR_PENDING ? null : current)
  }

  const addArea = (item: ServiceAreaItem) => {
    setAreas(current => current.some(other => areaKey(other) === areaKey(item)) ? current : [...current, item])
    setSavedNotice(false)
  }

  const removeArea = (item: ServiceAreaItem) => {
    setAreas(current => current.filter(other => areaKey(other) !== areaKey(item)))
    setSavedNotice(false)
  }

  const publish = async () => {
    if (!ready || !travelFeeMode) return
    if (farPending.include || farPending.exclude) {
      setSaveError(FAR_PENDING)
      return
    }
    setSaveError(null)
    try {
      await save.mutateAsync({
        address: address.trim(),
        postal_code: cepDigits(postalCode),
        ...(pickedPoint ? { latitude: pickedPoint.latitude, longitude: pickedPoint.longitude } : {}),
        complement: complement.trim() ? complement.trim() : null,
        radius_enabled: radiusEnabled,
        radius_km: radiusKm,
        areas: areas.map(({ kind, mode, name, city, state }) => ({ kind, mode, name, city, state })),
        travel_fee_mode: travelFeeMode,
        travel_fee_fixed: travelFeeMode === 'fixed' ? feeAmount(travelFeeMode, travelFeeValue) : null,
        travel_fee_per_km: travelFeeMode === 'per_km' ? feeAmount(travelFeeMode, travelFeeValue) : null,
      })
      if (fromProfile) {
        setSavedNotice(true)
        navigation.goBack()
        return
      }
      navigation.navigate('WeeklyAvailability')
    } catch (error) {
      setSaveError(getErrorMessage(error))
    }
  }

  return (
    <ProviderSetupShell
      testID="service-location"
      title={fromProfile ? 'Área de atendimento' : 'Onde você atende'}
      subtitle="O tutor vê só o bairro e a cidade, nunca o endereço."
      onBack={() => navigation.goBack()}
      step={fromProfile ? undefined : 'location'}
      loading={waiting}
      error={!waiting && location.isError ? getErrorMessage(location.error) : null}
      onRetry={() => { void location.refetch() }}
      footer={(
        <View style={{ backgroundColor: colors.surface.default }}>
        {saveError === FAR_PENDING ? (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
            <MGText variant="bodySmall" color="error" accessibilityRole="alert">{saveError}</MGText>
          </View>
        ) : null}
        <StepFooter
          testID="service-location-footer"
          primaryLabel={fromProfile ? 'Salvar' : 'Continuar'}
          primaryIcon={fromProfile ? undefined : <MGIcon name="arrow-right" size={18} color={colors.text.inverse} />}
          onPrimary={() => { void publish() }}
          primaryDisabled={!ready || save.isPending}
          loading={save.isPending}
          backLabel="Voltar ao passo anterior"
          onBack={() => navigation.goBack()}
        />
        </View>
      )}
    >
        {/* As sugestões abrem por cima da taxa, que vem depois do cartão. */}
        <View style={{ zIndex: 1 }}>
        <AddressPlaceCard>
        <MGTextField
          compact
          icon="map-pin"
          label="Endereço-base"
          required
          role="combobox"
          aria-expanded={suggestions.length > 0}
          accessibilityState={{ expanded: suggestions.length > 0 }}
          value={address}
          onChangeText={changeAddress}
          onFocus={() => {
            if (hideMenu.current) clearTimeout(hideMenu.current)
          }}
          onBlur={closeMenuSoon}
          maxLength={200}
          autoCapitalize="words"
          helperText={suggesting || suggestions.length > 0 ? undefined : 'Digite para ver sugestões, use a sua localização ou informe o CEP'}
          menu={suggesting && suggestions.length === 0 ? (
            <FieldWait label="Buscando endereços" />
          ) : suggestions.length > 0 ? (
            <FieldOptions
              onDismiss={dismissMenu}
              onHold={() => { if (hideMenu.current) clearTimeout(hideMenu.current) }}
              onRelease={closeMenuSoon}
              options={suggestions.map(item => ({
                key: `${item.latitude}-${item.longitude}-${item.label}`,
                label: item.label,
                onPress: () => chooseSuggestion(item),
              }))}
            />
          ) : null}
        />
        <CurrentLocationActions
          status={place.status}
          onPress={() => {
            void place.capture().then(found => { if (found) chooseSuggestion(found) })
          }}
        />
        <MGTextField
          compact
          icon="building-2"
          label="CEP"
          required
          value={postalCode}
          onChangeText={changePostalCode}
          keyboardType="number-pad"
          maxLength={9}
          onFocus={() => setCepLeft(false)}
          onBlur={() => setCepLeft(true)}
          error={cepMessage ?? undefined}
          helperText={cepMessage ? undefined : cepAddress ? `CEP de ${cepAddress}. O endereço-base e o ponto não mudaram.` : pickedPoint && cepCount === 0 ? 'Informe o CEP deste endereço para continuar' : 'Oito dígitos, no formato 00000-000'}
          menu={postalPending ? <FieldWait label="Buscando o CEP" /> : null}
        />
        <MGTextField
          compact
          icon="building-2"
          label="Complemento"
          placeholder="Apto, sala, ponto de referência"
          value={complement}
          onChangeText={value => {
            setComplement(value)
            setSavedNotice(false)
          }}
          maxLength={120}
          helperText="Opcional"
        />
        {point ? (
          <View style={{ gap: space[2] }}>
            {tileUrl ? (
              <ServiceLocationMap
                latitude={point.latitude}
                longitude={point.longitude}
                radiusKm={shownRadius}
                label={mapLabel(point, radiusKm, radiusEnabled)}
                tileUrl={tileUrl}
                onPick={movePin}
              />
            ) : tilesReady ? (
              <AddressMapPlaceholder
                accessibilityLabel="Mapa indisponível"
                label="O mapa não carregou. O ponto continua no endereço escolhido."
              />
            ) : (
              <FieldWait label="Localizando no mapa" />
            )}
            <MGText variant="caption" color="secondary">
              {!radiusEnabled ? 'Raio desligado: o mapa mostra só o endereço-base' : radiusKm == null ? 'Escolha o raio para ver a área no mapa' : `Raio de ${radiusKm} km`}
            </MGText>
            <MGText variant="caption" color="secondary">Toque no mapa para ajustar o ponto.</MGText>
            <MGText variant="caption" color="secondary">
              Powered by Geoapify · OpenStreetMap
            </MGText>
          </View>
        ) : preview.isFetching || movingPin || place.status === 'locating' ? (
          <FieldWait label={place.status === 'locating' || movingPin ? 'Localizando você no mapa' : 'Localizando no mapa'} />
        ) : (
          <AddressMapPlaceholder label={locateError ?? 'Informe um endereço e um CEP localizáveis para ver o ponto e o círculo.'} />
        )}
        {radiusEnabled ? <View style={{ gap: space[2] }}>
          <View style={{ gap: space[0.5] }}>
            <MGText variant="label">Até onde você vai<MGText variant="label" color="error"> *</MGText></MGText>
            <MGText variant="caption" color="secondary">Você aparece para tutores dentro deste raio.</MGText>
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel="Raio de atendimento" style={{ flexDirection: 'row', flexWrap: narrow ? 'wrap' : 'nowrap', gap: space[2] }}>
            {RADIUS_OPTIONS.map(option => (
              <View key={option} style={narrow ? { flexGrow: 1, flexBasis: '40%' } : { flex: 1, minWidth: 0 }}>
                <MGChip
                  label={`${option} km`}
                  accessibilityLabel={radiusKm === option ? `${option} km, selecionado` : `${option} km`}
                  accessibilityRole="radio"
                  variant="choice"
                  fill
                  selected={radiusKm === option}
                  onPress={() => {
                    setRadiusKm(current => current === option ? null : option)
                    setSavedNotice(false)
                  }}
                />
              </View>
            ))}
          </View>
        </View> : null}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, zIndex: 1 }}>
          <Pressable
            testID="service-area-toggle"
            accessibilityRole="button"
            accessibilityLabel={`Ajustar bairros e cidades${adjustSummary ? `, ${adjustSummary}` : ''}`}
            accessibilityState={{ expanded: adjusting }}
            aria-expanded={adjusting}
            aria-controls={adjusting ? 'service-area-panel' : undefined}
            onPress={() => {
              // Recolher desmonta as buscas e perderia o lugar que espera confirmação.
              if (adjusting && (farPending.include || farPending.exclude)) {
                setSaveError(FAR_PENDING)
                return
              }
              setAdjusting(open => !open)
            }}
            style={({ pressed }) => ({ minHeight: 48, paddingTop: space[3], flexDirection: 'row', alignItems: 'center', gap: space[3], opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
              <MGText variant="title">Ajustar bairros e cidades</MGText>
              <MGText variant="caption" color="secondary">
                {adjustSummary ? adjustSummary.charAt(0).toUpperCase() + adjustSummary.slice(1) : 'Opcional. Inclua lugares além do raio ou tire bairros.'}
              </MGText>
            </View>
            <MGText variant="label" color="link">{adjusting ? 'Fechar' : 'Abrir'}</MGText>
            <MGDisclosureChevron expanded={adjusting} size={18} color={colors.action.link} />
          </Pressable>
          <MGDisclosure open={adjusting} nativeID="service-area-panel">
            <View style={{ gap: space[5], paddingTop: space[3] }}>
              <MGSwitch
                testID="service-area-radius"
                label="Usar raio a partir do endereço"
                description="Desligado, você aparece só nos bairros e cidades incluídos."
                on={radiusEnabled}
                onChange={value => {
                  setRadiusEnabled(value)
                  setSavedNotice(false)
                }}
              />
              <ServiceAreaPicker
                testID="service-area-include"
                onPendingChange={pending => changePending('include', pending)}
                mode="include"
                title="Também atendo"
                description="Bairros ou cidades inteiras em que você também aparece."
                fieldLabel="Incluir bairro ou cidade"
                emptyText="Nenhum bairro ou cidade incluído."
                items={areas}
                base={point}
                onAdd={addArea}
                onRemove={removeArea}
              />
              <ServiceAreaPicker
                testID="service-area-exclude"
                onPendingChange={pending => changePending('exclude', pending)}
                mode="exclude"
                title="Não atendo"
                description="Bairros em que você não aparece, mesmo dentro do raio."
                fieldLabel="Excluir bairro"
                emptyText="Nenhum bairro excluído."
                items={areas}
                base={point}
                onAdd={addArea}
                onRemove={removeArea}
              />
            </View>
          </MGDisclosure>
        </View>
        {missingArea ? (
          <MGText testID="service-area-missing" variant="bodySmall" color="error" accessibilityRole="alert">
            Com o raio desligado, inclua ao menos um bairro ou cidade para continuar.
          </MGText>
        ) : null}
        </AddressPlaceCard>
        </View>
        {locateError && point ? (
          <MGText variant="bodySmall" color="error" accessibilityRole="alert">{locateError}</MGText>
        ) : null}
        <View style={{ gap: space[2] }}>
          <MGText variant="label">Taxa de deslocamento<MGText variant="label" color="error"> *</MGText></MGText>
          <View accessibilityRole="radiogroup" accessibilityLabel="Taxa de deslocamento" style={{ flexDirection: 'row', gap: space[2] }}>
            {FEE_OPTIONS.map(option => (
              <OptionCard
                key={option.id}
                testID={`fee-${option.id}`}
                label={option.label}
                selected={travelFeeMode === option.id}
                onPress={() => {
                  // Trocar de modalidade não leva o valor da anterior.
                  if (option.id !== travelFeeMode) setTravelFeeValue('')
                  setTravelFeeMode(option.id)
                  setSavedNotice(false)
                }}
              />
            ))}
          </View>
          {feeNeedsAmount(travelFeeMode) ? (
            <MGTextField
              key={travelFeeMode}
              compact
              label={travelFeeMode === 'fixed' ? 'Valor fixo' : 'Valor por km'}
              required
              value={moneyDisplay(travelFeeValue)}
              onChangeText={value => {
                setTravelFeeValue(previous => moneyDraftFromEdit(previous, value))
                setSavedNotice(false)
              }}
              keyboardType="number-pad"
              placeholder="R$ 0,00"
              error={feeInvalid ? 'Informe um valor maior que zero, até R$ 100.000,00.' : undefined}
              helperText={feeInvalid
                ? undefined
                : travelFeeMode === 'fixed'
                  ? 'O tutor vê este valor antes de pedir'
                  : 'O tutor paga ida e volta: km de ida × 2 × valor por km'}
            />
          ) : (
            <MGText variant="bodySmall" color="secondary">O tutor vê "Sem taxa de deslocamento" no seu perfil.</MGText>
          )}
        </View>
        {saveError && saveError !== FAR_PENDING ? (
          <MGText variant="bodySmall" color="error" accessibilityRole="alert">{saveError}</MGText>
        ) : null}
        {savedNotice ? (
          <MGEnter duration={motion.success}>
            <MGText variant="body" color="success" accessibilityRole="alert">Local de atendimento salvo.</MGText>
          </MGEnter>
        ) : null}
    </ProviderSetupShell>
  )
}

function pointFrom(location: ServiceLocation | undefined): LocatedPoint | null {
  if (!location?.label || location.latitude == null || location.longitude == null) return null
  return { latitude: location.latitude, longitude: location.longitude, label: location.label }
}
