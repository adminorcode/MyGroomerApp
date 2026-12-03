import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { MGButton, MGErrorState, MGIcon, MGText, MGTextField } from '../../design-system/components'
import { AddressMapPlaceholder, CheckboxRow, OptionCard } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import TaskSheet from '../../components/customer/TaskSheet'
import CurrentLocationActions from '../../components/customer/CurrentLocationActions'
import ServiceLocationMap from '../provider/ServiceLocationMap'
import { useCurrentPlace } from '../../hooks/useCurrentPlace'
import { useCustomerAddresses, useDeleteCustomerAddress, useSaveCustomerAddress } from '../../hooks/useCustomerAddresses'
import { ProfileStackParamList } from '../../navigation/types'
import {
    ADDRESS_LABELS,
    AddressLabel,
    addressLabelName,
    CustomerAddress,
} from '../../services/customerAddress.service'
import { AddressSuggestion, autocompleteServiceLocation, getMapTiles, reverseServiceLocation } from '../../services/provider.service'
import { getErrorMessage } from '../../utils/error'

type Props = {
    navigation: StackNavigationProp<ProfileStackParamList, 'AddressForm'>
    route: RouteProp<ProfileStackParamList, 'AddressForm'>
}

type PickedPoint = { latitude: number, longitude: number, label: string }

export default function AddressFormScreen({ navigation, route }: Props) {
    const { colors, elevation, radius, space } = useMGTheme()
    const addressId = route.params?.addressId
    const addresses = useCustomerAddresses()
    const save = useSaveCustomerAddress()
    const remove = useDeleteCustomerAddress()
    const place = useCurrentPlace()
    const current = addresses.data?.find(item => item.id === addressId)
    const [label, setLabel] = useState<AddressLabel | null>(null)
    const [address, setAddress] = useState('')
    const [complement, setComplement] = useState('')
    const [makeDefault, setMakeDefault] = useState(false)
    const [picked, setPicked] = useState<PickedPoint | null>(null)
    const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
    const [suggesting, setSuggesting] = useState(false)
    const [tileUrl, setTileUrl] = useState<string | null>(null)
    const [tilesReady, setTilesReady] = useState(false)
    const [hydrated, setHydrated] = useState(!addressId)
    const [formError, setFormError] = useState<string | null>(null)
    const [pinError, setPinError] = useState<string | null>(null)
    const [movingPin, setMovingPin] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const suggestTicket = useRef(0)
    // Texto que foi preenchido por escolha (edição ou sugestão) e não deve disparar busca. Compara o texto, não a ordem dos efeitos.
    const skipSuggestText = useRef<string | null>(null)
    const hideMenu = useRef<ReturnType<typeof setTimeout> | null>(null)
    const addressRef = useRef('')
    const askedGps = useRef(false)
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
        if (!addressId || hydrated || !addresses.data) return
        if (!current) {
            setHydrated(true)
            return
        }
        skipSuggestText.current = current.address
        setLabel(current.label)
        setAddress(current.address)
        setComplement(current.complement ?? '')
        setMakeDefault(current.is_default)
        setPicked({ latitude: current.latitude, longitude: current.longitude, label: current.address })
        setHydrated(true)
    }, [addressId, addresses.data, current, hydrated])

    useEffect(() => {
        if (addressId || askedGps.current || !hydrated) return
        askedGps.current = true
        void place.capture().then(found => {
            if (!found || addressRef.current.trim()) return
            applySuggestion(found)
        })
    }, [addressId, hydrated])

    useEffect(() => {
        const ticket = suggestTicket.current + 1
        suggestTicket.current = ticket
        if (skipSuggestText.current !== null && address === skipSuggestText.current) {
            skipSuggestText.current = null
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

    const applySuggestion = (item: AddressSuggestion) => {
        if (hideMenu.current) clearTimeout(hideMenu.current)
        skipSuggestText.current = item.address === addressRef.current ? null : item.address
        suggestTicket.current += 1
        setSuggestions([])
        setSuggesting(false)
        setAddress(item.address)
        setPicked({ latitude: item.latitude, longitude: item.longitude, label: item.address })
        setPinError(null)
        setFormError(null)
    }

    const changeAddress = (value: string) => {
        suggestTicket.current += 1
        setAddress(value)
        setPicked(null)
        setSuggestions([])
        setFormError(null)
    }

    const dismissMenu = () => {
        if (hideMenu.current) clearTimeout(hideMenu.current)
        suggestTicket.current += 1
        setSuggestions([])
        setSuggesting(false)
    }

    const movePin = (latitude: number, longitude: number) => {
        setMovingPin(true)
        setPinError(null)
        void reverseServiceLocation(latitude, longitude)
            .then(result => applySuggestion(result.data))
            .catch(error => setPinError(getErrorMessage(error)))
            .finally(() => setMovingPin(false))
    }

    const others = (addresses.data ?? []).filter(item => item.id !== addressId)
    const pickedPoint = picked && picked.label === address.trim() ? picked : null
    const menuOpen = suggestions.length > 0
    const missingCurrent = !!addressId && addresses.isSuccess && !current

    const submit = () => {
        if (!label) {
            setFormError('Escolha casa, trabalho ou outros.')
            return
        }
        if (!pickedPoint) {
            setFormError('Escolha um endereço sugerido ou a sua localização.')
            return
        }
        setFormError(null)
        save.mutate({
            id: addressId,
            body: {
                label,
                address: pickedPoint.label,
                complement: complement.trim() ? complement.trim() : null,
                latitude: pickedPoint.latitude,
                longitude: pickedPoint.longitude,
                is_default: others.length === 0 ? true : makeDefault,
            },
        }, {
            onSuccess: () => navigation.goBack(),
            onError: error => setFormError(getErrorMessage(error)),
        })
    }

    const removeAddress = (replacement?: CustomerAddress) => {
        if (!addressId) return
        remove.mutate({ id: addressId, replacementId: replacement?.id }, {
            onSuccess: () => navigation.goBack(),
            onError: error => setFormError(getErrorMessage(error)),
        })
    }

    const deleting = remove.isPending
    const loadingForm = addresses.isLoading || (!hydrated && !!addressId)
    const formReady = !loadingForm && !addresses.isError && !missingCurrent
    const replaceDefault = !!current && current.is_default && others.length > 0

    // AC-05: rodapé fixo com o salvar; na edição, "Excluir endereço" em vermelho logo abaixo.
    const footer = formReady ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2], backgroundColor: colors.surface.default, borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
            <MGButton label="Salvar endereço" size="lg" onPress={submit} loading={save.isPending} disabled={save.isPending || deleting} />
            {addressId && current ? (
                confirmDelete ? (
                    replaceDefault ? (
                        <View style={{ gap: space[2] }}>
                            <MGText variant="label">Escolha outro endereço padrão</MGText>
                            {others.map(item => (
                                <MGButton
                                    key={item.id}
                                    label={`Excluir e usar ${addressLabelName(item.label)}`}
                                    accessibilityLabel={`Excluir e usar ${addressLabelName(item.label)} como padrão`}
                                    variant="destructive"
                                    onPress={() => removeAddress(item)}
                                    loading={deleting}
                                />
                            ))}
                            <MGButton label="Cancelar" variant="tertiary" onPress={() => setConfirmDelete(false)} disabled={deleting} />
                        </View>
                    ) : (
                        <View style={{ gap: space[2] }}>
                            <MGButton
                                label="Confirmar exclusão"
                                accessibilityLabel="Confirmar exclusão"
                                variant="destructive"
                                onPress={() => removeAddress()}
                                loading={deleting}
                            />
                            <MGButton label="Cancelar" variant="tertiary" onPress={() => setConfirmDelete(false)} disabled={deleting} />
                        </View>
                    )
                ) : (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Excluir endereço"
                        disabled={save.isPending}
                        onPress={() => setConfirmDelete(true)}
                        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1.5], alignSelf: 'center', paddingHorizontal: space[3], borderRadius: radius.md, backgroundColor: pressed ? colors.feedback.errorSurface : 'transparent' })}
                    >
                        <MGIcon name="trash-2" size={18} color={colors.feedback.error} />
                        <MGText variant="label" color="error">Excluir endereço</MGText>
                    </Pressable>
                )
            ) : null}
        </View>
    ) : undefined

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <TaskSheet
            title={addressId ? 'Editar endereço' : 'Novo endereço'}
            subtitle="O ponto começa na sua localização e pode ser alterado."
            onBack={() => navigation.goBack()}
            scrollable
            footer={footer}
            testID="address-form"
        >
                {loadingForm ? (
                    <View style={{ alignItems: 'center', gap: space[2], padding: space[6] }}>
                        <ActivityIndicator accessibilityLabel="Carregando endereço" color={colors.action.primary} />
                        <MGText>Carregando endereço</MGText>
                    </View>
                ) : addresses.isError ? (
                    <MGErrorState message="Não foi possível carregar os endereços." onRetry={() => { void addresses.refetch() }} />
                ) : missingCurrent ? (
                    <MGErrorState message="Endereço não encontrado." onRetry={() => navigation.goBack()} retryLabel="Voltar" />
                ) : (
                    <>
                        <View style={{ gap: space[2] }} accessibilityRole="radiogroup" accessibilityLabel="Rótulo">
                            <MGText variant="label">Rótulo *</MGText>
                            <View style={{ flexDirection: 'row', gap: space[2] }}>
                                {ADDRESS_LABELS.map(option => (
                                    <OptionCard
                                        key={option.id}
                                        testID={`address-label-${option.id}`}
                                        label={option.name}
                                        icon={LABEL_ICON[option.id]}
                                        selected={label === option.id}
                                        onPress={() => { setLabel(option.id); setFormError(null) }}
                                    />
                                ))}
                            </View>
                        </View>
                        <View style={{ gap: space[1] }}>
                            <MGText variant="label">Endereço *</MGText>
                            <MGTextField
                                compact
                                hideLabel
                                icon="search"
                                label="Endereço"
                                accessibilityLabel="Endereço"
                                placeholder="Avenida Paulista, São Paulo"
                                role="combobox"
                                aria-expanded={menuOpen}
                                aria-controls="address-suggestions"
                                aria-autocomplete="list"
                                accessibilityState={{ expanded: menuOpen }}
                                value={address}
                                onChangeText={changeAddress}
                                onFocus={() => { if (hideMenu.current) clearTimeout(hideMenu.current) }}
                                onBlur={() => {
                                    if (hideMenu.current) clearTimeout(hideMenu.current)
                                    hideMenu.current = setTimeout(dismissMenu, 250)
                                }}
                                autoCapitalize="words"
                                maxLength={200}
                                helperText={menuOpen || suggesting ? undefined : 'Digite para ver sugestões'}
                                trailing={address ? (
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel="Limpar endereço"
                                        onPress={() => changeAddress('')}
                                        style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                                    >
                                        <MGIcon name="x" size={18} color={colors.text.secondary} />
                                    </Pressable>
                                ) : undefined}
                            />
                            {/* AC-05: as sugestões ficam no fluxo, coladas sob o campo, e empurram o restante. */}
                            {menuOpen ? (
                                <View
                                    nativeID="address-suggestions"
                                    role={'listbox' as 'list'}
                                    accessibilityLabel="Sugestões de endereço"
                                    style={{
                                        backgroundColor: colors.surface.default,
                                        borderRadius: radius.md,
                                        borderWidth: 1,
                                        borderColor: colors.border.subtle,
                                        overflow: 'hidden',
                                        ...elevation.low,
                                    }}
                                >
                                    {suggestions.slice(0, 5).map((item, index) => (
                                        <Pressable
                                            key={`${item.latitude}-${item.longitude}-${item.label}`}
                                            role="option"
                                            accessibilityLabel={item.label}
                                            onPressIn={() => { if (hideMenu.current) clearTimeout(hideMenu.current) }}
                                            onPress={() => applySuggestion(item)}
                                            style={({ pressed }) => ({
                                                minHeight: 56,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: space[3],
                                                paddingHorizontal: space[3],
                                                paddingVertical: space[2],
                                                borderTopWidth: index === 0 ? 0 : 1,
                                                borderTopColor: colors.border.subtle,
                                                backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
                                            })}
                                        >
                                            <MGIcon name="map-pin" size={18} color={colors.text.primary} />
                                            <View style={{ flex: 1, minWidth: 0 }}>
                                                <MGText variant="label" numberOfLines={1}>{item.address}</MGText>
                                                {item.label !== item.address ? <MGText variant="caption" color="secondary" numberOfLines={1}>{item.label}</MGText> : null}
                                            </View>
                                        </Pressable>
                                    ))}
                                </View>
                            ) : null}
                            {/* Espera das sugestões fica no fluxo, sob o campo: não cobre "Usar minha localização" nem o resto da tela. */}
                            {suggesting && suggestions.length === 0 ? <Wait label="Buscando endereços" /> : null}
                        </View>
                        <CurrentLocationActions
                            status={place.status}
                            onPress={() => {
                                void place.capture().then(found => { if (found) applySuggestion(found) })
                            }}
                        />
                        <View style={{ gap: space[2] }}>
                            <View style={{ gap: space[0.5] }}>
                                <MGText variant="label">Ponto no mapa</MGText>
                                {pickedPoint ? <MGText variant="caption" color="secondary">Toque no mapa para ajustar o ponto.</MGText> : null}
                            </View>
                            {pickedPoint ? (
                                tileUrl ? (
                                    <ServiceLocationMap
                                        latitude={pickedPoint.latitude}
                                        longitude={pickedPoint.longitude}
                                        radiusKm={null}
                                        label={`Mapa do endereço. ${pickedPoint.label}.`}
                                        tileUrl={tileUrl}
                                        onPick={movePin}
                                    />
                                ) : tilesReady ? (
                                    <AddressMapPlaceholder
                                        accessibilityLabel="Mapa indisponível"
                                        label="O mapa não carregou. O ponto continua no endereço escolhido."
                                    />
                                ) : (
                                    <Wait label="Localizando no mapa" />
                                )
                            ) : place.status === 'locating' || movingPin ? (
                                <Wait label="Localizando você no mapa" />
                            ) : (
                                <AddressMapPlaceholder label="Escolha um endereço sugerido para ver o ponto no mapa." />
                            )}
                            {pinError ? <MGText variant="bodySmall" color="error" accessibilityRole="alert">{pinError}</MGText> : null}
                        </View>
                        <MGTextField
                            compact
                            label="Complemento"
                            accessibilityLabel="Complemento"
                            placeholder="Apto, sala, ponto de referência"
                            value={complement}
                            onChangeText={setComplement}
                            maxLength={120}
                            helperText="Opcional"
                        />
                        <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: space[1] }}>
                            {others.length > 0 ? (
                                <CheckboxRow
                                    testID="address-default"
                                    label="Marcar como padrão"
                                    description={makeDefault ? 'Este endereço fica como padrão.' : undefined}
                                    checked={makeDefault}
                                    onChange={setMakeDefault}
                                />
                            ) : (
                                <MGText variant="caption" color="secondary" style={{ paddingVertical: space[3] }}>Este endereço fica como padrão.</MGText>
                            )}
                        </View>
                        {formError ? <MGText variant="bodySmall" color="error" accessibilityRole="alert">{formError}</MGText> : null}
                    </>
                )}
        </TaskSheet>
        </KeyboardAvoidingView>
    )
}

const LABEL_ICON: Record<AddressLabel, 'house' | 'building-2' | 'map-pin'> = {
    home: 'house',
    work: 'building-2',
    other: 'map-pin',
}

function Wait({ label }: { label: string }) {
    const { colors, space } = useMGTheme()
    return (
        <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ActivityIndicator size="small" color={colors.action.primary} />
            <MGText>{label}</MGText>
        </View>
    )
}
