import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPublicProfessionalTypes } from '../../services/professionalRegistration.service'
import { ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { HomeStackParamList } from '../../navigation/types'
import { useFetchCategories } from '../../hooks/useCategory'
import { useGetAllServices } from '../../hooks/useServices'
import { useCoverageSearch } from '../../hooks/useProviders'
import { CoverageProvider, CoverageSearchParams } from '../../types/provider.types'
import CurrentLocationActions from '../../components/customer/CurrentLocationActions'
import { useCurrentPlace } from '../../hooks/useCurrentPlace'
import { useCustomerAddresses } from '../../hooks/useCustomerAddresses'
import { addressLabelName, CustomerAddress } from '../../services/customerAddress.service'
import { addFavoriteProvider, removeFavoriteProvider } from '../../services/favorite.service'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { MGIconName } from '../../design-system/components/MGIcon'
import { space } from '../../design-system/tokens'
import { MGButton, MGChip, MGDisclosure, MGDisclosureChevron, MGEmptyState, MGErrorState, MGIcon, MGIconButton, MGScreen, MGText, MGTextField } from '../../design-system/components'
import { GroomerSearchCard } from '../../design-system/patterns'
import { formatMoney } from '../../utils/formatMoney'
import { formatRating } from '../../utils/formatRating'
import { getErrorMessage } from '../../utils/error'
import SearchFilterPanel from '../../components/customer/search/SearchFilterPanel'
import { filterSearchProviders, SearchFilterValues, SearchPanel, SearchSort } from '../../components/customer/search/searchFilters'

type Props = {
    navigation: StackNavigationProp<HomeStackParamList, 'TutorSearch'>
    route: RouteProp<HomeStackParamList, 'TutorSearch'>
}

type Option = { id: string, name: string }
type ChosenAddress = { id?: string, address: string, latitude: number, longitude: number }
type Tab = 'profissionais' | 'servicos'
type ServiceGroup = { id: string, name: string, providers: CoverageProvider[], minPrice: number }
const PAGE_SIZE = 15

function fromSaved(item: CustomerAddress): ChosenAddress {
    return { id: item.id, address: item.address, latitude: item.latitude, longitude: item.longitude }
}

function countLabel(count: number) {
    return count === 1 ? '1 profissional' : `${count} profissionais`
}

function saoPauloDate(instant: Date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
}

function availabilityCopy(item: CoverageProvider) {
    if (item.available_today) return 'Disponível hoje'
    if (!item.next_available_on) return undefined
    const today = saoPauloDate(new Date())
    const tomorrow = saoPauloDate(new Date(new Date(`${today}T12:00:00-03:00`).getTime() + 24 * 60 * 60 * 1000))
    if (item.next_available_on === tomorrow) return 'Próxima disponibilidade: amanhã'
    const label = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short' })
        .format(new Date(`${item.next_available_on}T12:00:00-03:00`))
    return `Próxima disponibilidade: ${label}`
}

function useDebounced(value: string, delay: number) {
    const [debounced, setDebounced] = useState(value)
    useEffect(() => {
        const handle = setTimeout(() => setDebounced(value), delay)
        return () => clearTimeout(handle)
    }, [value, delay])
    return debounced
}

/**
 * Quem atende (plano 028): a marca fica no topo autenticado.
 * A faixa teal traz voltar e o título. Modalidade, ordenação, preço, avaliação e raio abrem cada um o seu painel.
 */
export default function TutorSearchScreen({ navigation, route }: Props) {
    const theme = useMGTheme()
    const categories = useFetchCategories()
    const [categoryId, setCategoryId] = useState(route.params?.categoryId ?? '')
    const [serviceId, setServiceId] = useState(route.params?.serviceId ?? '')
    const [text, setText] = useState('')
    const [tab, setTab] = useState<Tab>('profissionais')
    const [chosen, setChosen] = useState<ChosenAddress | null>(null)
    const [changing, setChanging] = useState(false)
    const [panel, setPanel] = useState<SearchPanel | null>(null)
    const retainedPanel = useRef<SearchPanel | null>(null)
    if (panel) retainedPanel.current = panel
    const renderedPanel = panel ?? retainedPanel.current
    // Cada abertura monta o painel de novo: Cancelar descarta o rascunho mesmo se o painel reabrir durante a animação.
    const [panelOpenCount, setPanelOpenCount] = useState(0)
    const [onlyToday, setOnlyToday] = useState(false)
    const [sortKey, setSortKey] = useState<SearchSort>('relevance')
    const [minPrice, setMinPrice] = useState<number | null>(null)
    const [maxPrice, setMaxPrice] = useState<number | null>(null)
    const [onlyReviewed, setOnlyReviewed] = useState(false)
    const [minRating, setMinRating] = useState<number | null>(null)
    const [professionalTypeId, setProfessionalTypeId] = useState('')
    const [maxKm, setMaxKm] = useState<number | null>(null)
    const [query, setQuery] = useState<CoverageSearchParams | null>(null)
    const [openServiceId, setOpenServiceId] = useState<string | null>(null)
    const [shown, setShown] = useState(PAGE_SIZE)
    const [favorites, setFavorites] = useState<Record<string, boolean>>({})
    const debouncedText = useDebounced(text, 300)
    const totalRef = useRef(0)
    const scrollReady = useRef(false)

    const catalog = useGetAllServices()
    const professionalTypes = useQuery({ queryKey: ['professional-types-public'], queryFn: getPublicProfessionalTypes, retry: false })
    const search = useCoverageSearch(query)
    const savedAddresses = useCustomerAddresses()
    const place = useCurrentPlace()
    const seeded = useRef(false)

    useEffect(() => {
        if (!savedAddresses.isSuccess || chosen) return
        const preferred = savedAddresses.data?.find(item => item.is_default) ?? savedAddresses.data?.[0]
        if (preferred) {
            setChosen(fromSaved(preferred))
            return
        }
        if (seeded.current) return
        seeded.current = true
        void place.capture().then(found => {
            if (found) setChosen({ address: found.address, latitude: found.latitude, longitude: found.longitude })
        })
    }, [savedAddresses.isSuccess, savedAddresses.data, chosen, place])

    useEffect(() => {
        if (!chosen) return
        const trimmed = debouncedText.trim()
        const next: CoverageSearchParams = {
            address: chosen.address,
            latitude: chosen.latitude,
            longitude: chosen.longitude,
            service_id: serviceId || undefined,
            category_id: categoryId || undefined,
            q: trimmed || undefined,
        }
        setQuery(current => {
            if (
                current
                && current.address === next.address
                && current.latitude === next.latitude
                && current.longitude === next.longitude
                && current.service_id === next.service_id
                && current.category_id === next.category_id
                && current.q === next.q
            ) return current
            return next
        })
        setOpenServiceId(null)
    }, [chosen, categoryId, serviceId, debouncedText])

    const chooseAddress = (item: ChosenAddress) => {
        setChosen(item)
        setChanging(false)
    }

    const providers = search.data?.providers ?? []
    const filterValues: SearchFilterValues = { categoryId, serviceId, minPrice, maxPrice, minRating, onlyReviewed, maxKm, sortKey, professionalTypeId }
    const selectedTypeName = professionalTypes.data?.find(type => type.id === professionalTypeId)?.name
    const filtered = useMemo(() => filterSearchProviders(providers, filterValues, onlyToday, selectedTypeName), [providers, filterValues, onlyToday, selectedTypeName])

    const groups = useMemo<ServiceGroup[]>(() => {
        const byId = new Map<string, ServiceGroup>()
        for (const provider of filtered) {
            for (const service of provider.services) {
                if (!service.service_id) continue
                const price = Number(service.price)
                const current = byId.get(service.service_id)
                if (current) {
                    current.providers.push(provider)
                    current.minPrice = Math.min(current.minPrice, price)
                } else {
                    byId.set(service.service_id, { id: service.service_id, name: service.service_name, providers: [provider], minPrice: price })
                }
            }
        }
        return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    }, [filtered])

    const categoryOptions = (categories.data ?? []) as Option[]
    // Atalhos usam IDs reais do catálogo; não criam modalidades sem oferta.
    const categoryNames = new Set(categoryOptions.map(item => item.name.toLocaleLowerCase('pt-BR')))
    const serviceShortcuts = ((catalog.data ?? []) as Option[]).filter(item => !categoryNames.has(item.name.toLocaleLowerCase('pt-BR')))
    const savedList = savedAddresses.data ?? []
    const filterCount = [Boolean(categoryId), Boolean(serviceId), Boolean(professionalTypeId), minPrice != null || maxPrice != null, minRating != null || onlyReviewed, maxKm != null, onlyToday].filter(Boolean).length
    const filterLabel = filterCount === 0 ? 'Filtros' : filterCount === 1 ? 'Filtros, 1 aplicado' : `Filtros, ${filterCount} aplicados`
    const viewing = openServiceId ? groups.find(group => group.id === openServiceId) ?? null : null
    const groomerItems = viewing ? viewing.providers : filtered
    const listItems = tab === 'servicos' && !viewing ? groups : groomerItems
    const resultKey = `${tab}|${viewing?.id ?? ''}|${onlyToday}|${sortKey}|${minPrice ?? ''}|${maxPrice ?? ''}|${minRating ?? ''}|${onlyReviewed}|${maxKm ?? ''}|${professionalTypeId}|${query?.address ?? ''}|${query?.category_id ?? ''}|${query?.service_id ?? ''}|${query?.q ?? ''}|${filtered.length}|${groups.length}`
    totalRef.current = listItems.length

    useEffect(() => {
        setShown(PAGE_SIZE)
    }, [resultKey])

    const visibleGroomers = groomerItems.slice(0, shown)
    const visibleGroups = groups.slice(0, shown)

    const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent
        if (!scrollReady.current) {
            scrollReady.current = true
            return
        }
        if (contentOffset.y < 48) return
        const remaining = contentSize.height - layoutMeasurement.height - contentOffset.y
        if (remaining > 320) return
        setShown(current => current >= totalRef.current ? current : Math.min(totalRef.current, current + PAGE_SIZE))
    }

    const togglePanel = (next: SearchPanel) => {
        if (panel !== next) setPanelOpenCount(count => count + 1)
        setPanel(current => current === next ? null : next)
    }

    const chooseCategory = (id: string) => {
        setCategoryId(id)
        setServiceId('')
    }

    const applyPanel = (value: SearchFilterValues) => {
        if (panel === 'preco') { setMinPrice(value.minPrice); setMaxPrice(value.maxPrice) }
        if (panel === 'avaliacao') { setMinRating(value.minRating); setOnlyReviewed(value.onlyReviewed) }
        if (panel === 'raio') setMaxKm(value.maxKm)
        if (panel === 'ordenar') setSortKey(value.sortKey)
        if (panel === 'filtros') { setCategoryId(value.categoryId); setServiceId(value.serviceId); setProfessionalTypeId(value.professionalTypeId) }
        setOpenServiceId(null)
        setPanel(null)
    }

    const isFavorite = (item: CoverageProvider) => favorites[item.provider_id] ?? item.is_favorite === true

    const toggleFavorite = (item: CoverageProvider) => {
        const next = !isFavorite(item)
        setFavorites(current => ({ ...current, [item.provider_id]: next }))
        const request = next ? addFavoriteProvider(item.provider_id) : removeFavoriteProvider(item.provider_id)
        void request.catch(() => setFavorites(current => ({ ...current, [item.provider_id]: !next })))
    }

    // v1.1 (plano 056, quadro T-TutorSearch): voltar e título sobre o canvas, sem faixa nem divisor.
    const discoveryBand = (
        <View style={[styles.headerRow, { marginLeft: -theme.space[3], paddingTop: theme.space[2], paddingBottom: theme.space[3] }]}>
            <MGIconButton
                accessibilityLabel="Voltar"
                icon={<MGIcon name="chevron-left" size={22} color={theme.colors.text.primary} />}
                onPress={() => navigation.goBack()}
            />
            <View style={styles.headerText}>
                <MGText variant="subheading" accessibilityRole="header">Quem atende</MGText>
                <MGText variant="bodySmall" color="secondary">Profissionais que atendem no seu endereço</MGText>
            </View>
        </View>
    )

    return (
        <MGScreen>
            {discoveryBand}
            <View style={styles.flex}>
                <ScrollView
                    testID="explorar-scroll"
                    style={styles.flex}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.scroll}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                >
                    <MGText variant="label" style={{ marginBottom: theme.space[1] }}>Endereço do atendimento</MGText>
                    {/* Endereço escolhido é texto com ação "Trocar", não campo: sem borda nem fundo de input. */}
                    <View style={chosen ? styles.addressPlain : [styles.addressCard, { backgroundColor: theme.colors.surface.default, borderColor: theme.colors.border.subtle, borderRadius: theme.radius.lg }]}>
                        {chosen ? (
                            <>
                                <View style={styles.addressRow}>
                                    <MGIcon name="map-pin" size={18} color={theme.colors.text.secondary} />
                                    <MGText variant="body" numberOfLines={1} style={styles.addressText}>{chosen.address}</MGText>
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={changing ? 'Fechar troca de endereço' : 'Trocar endereço'}
                                        accessibilityState={{ expanded: changing }}
                                        onPress={() => setChanging(current => !current)}
                                        style={({ pressed }) => [styles.changeLink, { opacity: pressed ? 0.6 : 1 }]}
                                    >
                                        <MGText variant="label" color="link">{changing ? 'Fechar' : 'Trocar'}</MGText>
                                        <MGIcon name="chevron-right" size={16} color={theme.colors.action.link} />
                                    </Pressable>
                                </View>
                                {changing ? (
                                    <View style={{ gap: theme.space[2], marginTop: theme.space[2] }}>
                                        {savedList.length > 0 ? (
                                            <View style={styles.wrap}>
                                                {savedList.map(item => {
                                                    const selected = chosen.id === item.id
                                                    const name = item.is_default ? `${addressLabelName(item.label)} · Padrão` : addressLabelName(item.label)
                                                    return (
                                                        <MGChip
                                                            key={item.id}
                                                            label={name}
                                                            accessibilityLabel={selected ? `${name}, selecionado` : name}
                                                            selected={selected}
                                                            onPress={() => chooseAddress(fromSaved(item))}
                                                        />
                                                    )
                                                })}
                                            </View>
                                        ) : null}
                                        <CurrentLocationActions
                                            status={place.status}
                                            onPress={() => {
                                                void place.capture().then(found => {
                                                    if (found) chooseAddress({ address: found.address, latitude: found.latitude, longitude: found.longitude })
                                                })
                                            }}
                                        />
                                    </View>
                                ) : null}
                            </>
                        ) : (
                            <View style={{ gap: theme.space[2] }}>
                                <MGText variant="bodySmall" color="secondary">
                                    {place.status === 'locating' ? 'Localizando você…' : 'Escolha um endereço para ver quem atende.'}
                                </MGText>
                                {place.status === 'idle' || place.status === 'denied' || place.status === 'unavailable' ? (
                                    <CurrentLocationActions
                                        status={place.status}
                                        onPress={() => {
                                            void place.capture().then(found => {
                                                if (found) chooseAddress({ address: found.address, latitude: found.latitude, longitude: found.longitude })
                                            })
                                        }}
                                    />
                                ) : null}
                                {savedList.length === 0 && place.status !== 'locating' ? (
                                    <MGButton
                                        label="Cadastrar endereço"
                                        variant="tertiary"
                                        fullWidth={false}
                                        onPress={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'Addresses' })}
                                    />
                                ) : null}
                            </View>
                        )}
                    </View>

                    <MGTextField
                        compact
                        hideLabel
                        icon="search"
                        label="Profissional, serviço ou tipo de atendimento"
                        accessibilityLabel="Profissional, serviço ou tipo de atendimento"
                        placeholder="Profissional ou serviço"
                        value={text}
                        onChangeText={setText}
                        maxLength={100}
                    />

                    {/* v1.1 (D-04): modalidades em chips com a seleção em text.primary, nunca rosa. */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
                        <CategoryChip name="Todos" selected={!categoryId && !serviceId} onPress={() => chooseCategory('')} />
                        {categoryOptions.map(option => (
                            <CategoryChip
                                key={option.id}
                                name={option.name}
                                selected={categoryId === option.id && !serviceId}
                                onPress={() => chooseCategory(option.id)}
                            />
                        ))}
                        {serviceShortcuts.map(option => (
                            <CategoryChip key={`service-${option.id}`} name={option.name} selected={serviceId === option.id} onPress={() => { setCategoryId(''); setServiceId(option.id) }} />
                        ))}
                    </ScrollView>

                    <View style={[styles.todayRow, styles.addressCard, { backgroundColor: theme.colors.surface.default, borderColor: theme.colors.border.subtle, borderRadius: theme.radius.lg, paddingHorizontal: theme.space[2], paddingVertical: theme.space[2] }]}>
                        <MGIcon name="calendar-days" size={20} color={theme.colors.text.primary} />
                        <MGText variant="bodySmall" style={{ flex: 1 }}>Ver apenas disponíveis hoje</MGText>
                        <Switch
                            accessibilityLabel="Ver apenas disponíveis hoje"
                            value={onlyToday}
                            onValueChange={value => { setOnlyToday(value); setOpenServiceId(null) }}
                            trackColor={{ false: theme.colors.border.control, true: theme.colors.text.primary }}
                            thumbColor={theme.colors.surface.default}
                        />
                    </View>

                    <View role="tablist" accessibilityLabel="Como explorar" style={[styles.tabs, { borderBottomColor: theme.colors.border.subtle }]}>
                        <TabButton label={`Profissionais (${filtered.length})`} accessibilityLabel="Profissionais" selected={tab === 'profissionais'} onPress={() => { setTab('profissionais'); setOpenServiceId(null) }} />
                        <TabButton label="Serviços" selected={tab === 'servicos'} onPress={() => setTab('servicos')} />
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.pills}>
                        <Pill label={filterLabel} icon="sliders-horizontal" caret selected={panel === 'filtros'} onPress={() => togglePanel('filtros')} />
                        <Pill label="Ordenar" icon="arrow-up-down" caret active={sortKey !== 'relevance'} selected={panel === 'ordenar'} onPress={() => togglePanel('ordenar')} />
                        <Pill label="Preço" caret active={minPrice != null || maxPrice != null} selected={panel === 'preco'} onPress={() => togglePanel('preco')} />
                        <Pill label="Avaliação" icon="star" caret active={minRating != null || onlyReviewed} selected={panel === 'avaliacao'} onPress={() => togglePanel('avaliacao')} />
                        <Pill label="Raio" icon="map-pin" caret active={maxKm != null} selected={panel === 'raio'} onPress={() => togglePanel('raio')} />
                    </ScrollView>

                    <MGDisclosure open={panel !== null} nativeID="search-filter-panel">
                        {renderedPanel ? (
                            <SearchFilterPanel key={`${renderedPanel}-${panelOpenCount}`} panel={renderedPanel} value={filterValues}
                                categories={categoryOptions} categoriesLoading={categories.isLoading} categoriesError={categories.isError}
                                professionalTypes={professionalTypes.data ?? []}
                                onRetryCategories={() => { void categories.refetch() }} address={chosen?.address}
                                onApply={applyPanel} onCancel={() => setPanel(null)} />
                        ) : null}
                    </MGDisclosure>

                    <View style={styles.results}>
                        {search.data && search.isFetching ? <View style={styles.refreshing} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color={theme.colors.action.primary} /><MGText variant="caption" color="secondary">Atualizando resultados…</MGText></View> : null}
                        {query === null ? null : !search.data && search.isPaused && !search.isFetching ? (
                            <MGErrorState message="Não foi possível conectar. Verifique sua internet e tente novamente." onRetry={() => search.refetch()} />
                        ) : !search.data && (search.isFetching || !search.isError) ? (
                            <View style={styles.status} accessibilityLabel="Buscando profissionais">
                                <MGText variant="body" style={styles.message}>Buscando profissionais</MGText>
                            </View>
                        ) : search.isError && !search.data ? (
                            <MGErrorState message={getErrorMessage(search.error)} onRetry={() => search.refetch()} />
                        ) : filtered.length === 0 ? (
                            <MGEmptyState title="Nenhum profissional encontrado" description="Nenhum profissional atende este endereço." />
                        ) : tab === 'profissionais' || viewing ? (
                            <>
                                {viewing ? null : (
                                    <View style={[styles.countRow, { marginBottom: theme.space[3] }]}>
                                        <MGText variant="subheading" accessibilityRole="header">{countLabel(filtered.length)}</MGText>
                                        <MGText variant="caption" color="secondary" style={styles.flex}>o raio de cada um define quem aparece</MGText>
                                    </View>
                                )}
                                {viewing ? (
                                    <>
                                        <Pressable accessibilityRole="button" accessibilityLabel="Voltar aos serviços" onPress={() => setOpenServiceId(null)} style={styles.backLink}>
                                            <MGIcon name="chevron-left" size={18} color={theme.colors.action.link} />
                                            <MGText variant="label" color="link">Serviços</MGText>
                                        </Pressable>
                                        <MGText variant="subheading">{viewing.name}</MGText>
                                        <MGText variant="bodySmall" color="secondary" style={{ marginBottom: theme.space[3] }}>
                                            {countLabel(viewing.providers.length)} atendem no seu endereço
                                        </MGText>
                                    </>
                                ) : null}
                                {visibleGroomers.map(item => (
                                    <ProviderCard
                                        key={item.provider_id}
                                        item={item}
                                        favorite={isFavorite(item)}
                                        onFavorite={() => toggleFavorite(item)}
                                        onPress={() => openProfile(item)}
                                    />
                                ))}
                            </>
                        ) : (
                            <>
                                {visibleGroups.map(group => (
                                    <Pressable
                                        key={group.id}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${group.name}, ${countLabel(group.providers.length)}, a partir de ${formatMoney(group.minPrice)}`}
                                        onPress={() => setOpenServiceId(group.id)}
                                        style={({ pressed }) => [styles.serviceCard, { borderRadius: theme.radius.lg, backgroundColor: pressed ? theme.colors.surface.canvas : theme.colors.surface.default, borderColor: theme.colors.border.subtle }]}
                                    >
                                        <View style={{ flex: 1, gap: theme.space[1] }}>
                                            <MGText variant="title" style={{ fontFamily: theme.fonts.extrabold, fontWeight: 'normal' }}>{group.name}</MGText>
                                            <MGText variant="bodySmall" color="secondary">{countLabel(group.providers.length)}</MGText>
                                            <MGText variant="subheading" color="support" style={{ fontFamily: theme.fonts.display }}>{`A partir de ${formatMoney(group.minPrice)}`}</MGText>
                                        </View>
                                        <MGIcon name="chevron-right" size={20} color={theme.colors.text.secondary} />
                                    </Pressable>
                                ))}
                                <MGText variant="caption" color="secondary" style={{ marginTop: theme.space[2] }}>
                                    Serviços sem profissional no seu raio não aparecem aqui.
                                </MGText>
                            </>
                        )}
                    </View>
                </ScrollView>
            </View>
        </MGScreen>
    )

    function openProfile(item: CoverageProvider) {
        if (!query) return
        navigation.navigate('GroomerProfile', {
            providerServiceId: item.id,
            customerLocation: query.address,
            ...(query.latitude != null && query.longitude != null
                ? { customerLatitude: query.latitude, customerLongitude: query.longitude }
                : {}),
        })
    }
}

function ProviderCard({ item, favorite, onFavorite, onPress }: { item: CoverageProvider, favorite: boolean, onFavorite: () => void, onPress: () => void }) {
    const rating = formatRating(item.average_rating)
    return (
        <GroomerSearchCard
            variant="discovery"
            name={item.name}
            services={item.services.map(service => service.service_name)}
            priceLabel={formatMoney(item.price)}
            ratingLabel={rating === 'Sem avaliações' ? undefined : rating}
            reviewCount={item.review_count}
            distanceLabel={`${Number(item.distance_km).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`}
            photoUrl={item.profile_picture}
            verified={item.is_verified === true}
            availabilityLabel={availabilityCopy(item)}
            homeLabel={item.attends_at_home ? 'Atendimento domiciliar' : undefined}
            favorite={favorite}
            onFavorite={onFavorite}
            onPress={onPress}
        />
    )
}

function Pill({ label, icon, caret = false, selected, active = false, onPress }: { label: string, icon?: MGIconName, caret?: boolean, selected: boolean, active?: boolean, onPress: () => void }) {
    const { colors, radius, fonts } = useMGTheme()
    const visible = label.replace(/, (\d+) aplicados?$/, ' ($1)')
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={active ? 'Seleção aplicada. Abra para revisar ou alterar.' : 'Abre as opções. Confirme as mudanças em Aplicar.'}
            accessibilityState={{ expanded: selected }}
            aria-expanded={selected}
            aria-controls={selected ? 'search-filter-panel' : undefined}
            onPress={onPress}
            style={({ pressed }) => [
                styles.pill,
                {
                    borderRadius: radius.md,
                    borderColor: selected || active ? colors.text.primary : colors.border.subtle,
                    borderWidth: selected || active ? 2 : 1,
                    backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
                },
            ]}
        >
            {icon ? <MGIcon name={icon} size={16} color={colors.text.primary} /> : null}
            <MGText variant="label" style={{ color: colors.text.primary, fontFamily: selected || active ? fonts.extrabold : fonts.semibold, fontWeight: 'normal' }}>{visible}</MGText>
            {caret ? <MGDisclosureChevron expanded={selected} size={14} color={colors.text.primary} /> : null}
        </Pressable>
    )
}

function CategoryChip({ name, selected, onPress }: { name: string, selected: boolean, onPress: () => void }) {
    return (
        <MGChip
            label={name}
            accessibilityLabel={selected ? `${name}, selecionado` : name}
            selected={selected}
            onPress={onPress}
        />
    )
}

function TabButton({ label, accessibilityLabel, selected, onPress }: { label: string, accessibilityLabel?: string, selected: boolean, onPress: () => void }) {
    const { colors, fonts } = useMGTheme()
    return (
        <Pressable
            role="tab"
            accessibilityRole="tab"
            accessibilityLabel={accessibilityLabel ?? label}
            aria-selected={selected}
            accessibilityState={{ selected }}
            onPress={onPress}
            style={[styles.tab, { borderBottomColor: selected ? colors.text.primary : 'transparent' }]}
        >
            {/* v1.1 (D-04/D-05): aba ativa em text.primary 800 com sublinhado escuro; o rosa fica no CTA. */}
            <MGText variant="label" style={{ color: selected ? colors.text.primary : colors.text.secondary, fontFamily: selected ? fonts.extrabold : fonts.semibold, fontWeight: 'normal' }}>{label}</MGText>
        </Pressable>
    )
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    headerText: { flex: 1, gap: space[1] },
    scroll: { paddingBottom: space[6] },
    addressCard: { borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[0.5], marginBottom: space[3] },
    addressPlain: { marginBottom: space[3] },
    countRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: space[3] },
    addressRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    addressText: { flex: 1 },
    changeLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: space[2] },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
    categories: { gap: space[2], paddingTop: space[1], paddingBottom: space[3] },
    todayRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 48 },
    tabs: { flexDirection: 'row', borderBottomWidth: 1, marginBottom: space[3] },
    tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3 },
    filterScroll: { flexGrow: 0, marginBottom: space[2] },
    pills: { flexDirection: 'row', gap: space[2], paddingBottom: space[1] },
    pill: { minHeight: 44, paddingVertical: space[1], paddingHorizontal: space[3], borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: space[1] },
    panel: { borderWidth: 1, padding: space[3], marginBottom: space[3] },
    groupLabel: { marginBottom: space[2] },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingBottom: space[3] },
    option: { minHeight: 48, paddingHorizontal: space[3], flexDirection: 'row', alignItems: 'center', gap: space[1] },
    clearFilters: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
    results: { marginTop: space[2], minHeight: 120 },
    serviceCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, padding: space[4], marginBottom: space[2] },
    backLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: space[1], marginBottom: space[2] },
    status: { alignItems: 'center', gap: space[3] },
    refreshing: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] },
    message: { textAlign: 'center' },
})
