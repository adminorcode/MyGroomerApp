import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPublicProfessionalTypes } from '../../services/professionalRegistration.service'
import { ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { HomeStackParamList } from '../../navigation/types'
import { useFetchCategories } from '../../hooks/useCategory'
import { useGetAllServices } from '../../hooks/useServices'
import { useCoverageSearch } from '../../hooks/useProviders'
import { CoverageProvider, CoverageSearchParams } from '../../types/provider.types'
import CurrentLocationActions from '../../components/customer/CurrentLocationActions'
import { useCurrentPlace } from '../../hooks/useCurrentPlace'
import { usePets } from '../../hooks/usePets'
import { useCustomerAddresses } from '../../hooks/useCustomerAddresses'
import { addressLabelName, CustomerAddress } from '../../services/customerAddress.service'
import { addFavoriteProvider, removeFavoriteProvider } from '../../services/favorite.service'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { control, space } from '../../design-system/tokens'
import { MGButton, MGChip, MGEmptyState, MGErrorState, MGIcon, MGIconButton, MGScreen, MGText, MGTextField } from '../../design-system/components'
import { GroomerSearchCard } from '../../design-system/patterns'
import { formatMoney } from '../../utils/formatMoney'
import { formatRating } from '../../utils/formatRating'
import { getErrorMessage } from '../../utils/error'
import { SERVICE_SPECIES, speciesPlural } from '../../utils/serviceSpecies'
import SearchFilterSheet from '../../components/customer/search/SearchFilterPanel'
import { countSearchFilters, DEFAULT_SEARCH_FILTERS, filterSearchProviders, SearchFilterDraft, SearchFilterValues, SearchSort, sortLabel, speciesFromPets, SpeciesFilter } from '../../components/customer/search/searchFilters'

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

function servicesLabel(count: number) {
    return count === 1 ? '1 serviço' : `${count} serviços`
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
 * Quem atende (plano 056, SRCH-01..09): voltar + título com o endereço em linha; busca + Filtros; chips com "Hoje";
 * ordenar, distância, preço, avaliação, tipo e serviço na folha "Filtros" (rascunho + "Ver N profissionais").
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
    // Folha "Filtros" (SRCH-04): rascunho próprio; só "Ver N profissionais" aplica.
    const [sheetOpen, setSheetOpen] = useState(false)
    const [onlyToday, setOnlyToday] = useState(false)
    const [sortKey, setSortKey] = useState<SearchSort>('relevance')
    const [minPrice, setMinPrice] = useState<number | null>(null)
    const [maxPrice, setMaxPrice] = useState<number | null>(null)
    const [onlyReviewed, setOnlyReviewed] = useState(false)
    const [minRating, setMinRating] = useState<number | null>(null)
    const [professionalTypeId, setProfessionalTypeId] = useState('')
    const [maxKm, setMaxKm] = useState<number | null>(null)
    const [species, setSpecies] = useState<SpeciesFilter>('')
    const [petsChecked, setPetsChecked] = useState(false)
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
    const pets = usePets()
    const speciesTouched = useRef(false)

    // Plano 074 (AC-10): preenche a espécie uma vez por abertura, antes da primeira busca. Falha ao
    // carregar os pets não impede a busca, e a escolha do tutor nunca é trocada.
    useEffect(() => {
        if (petsChecked || pets.isFetching) return
        if (!speciesTouched.current) setSpecies(speciesFromPets(pets.data))
        setPetsChecked(true)
    }, [petsChecked, pets.isFetching, pets.data])

    const chooseSpecies = (next: SpeciesFilter) => {
        speciesTouched.current = true
        setSpecies(next)
        setOpenServiceId(null)
    }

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
        if (!chosen || !petsChecked) return
        const trimmed = debouncedText.trim()
        const next: CoverageSearchParams = {
            address: chosen.address,
            latitude: chosen.latitude,
            longitude: chosen.longitude,
            service_id: serviceId || undefined,
            category_id: categoryId || undefined,
            species: species || undefined,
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
                && current.species === next.species
                && current.q === next.q
            ) return current
            return next
        })
        setOpenServiceId(null)
    }, [chosen, petsChecked, categoryId, serviceId, species, debouncedText])

    const chooseAddress = (item: ChosenAddress) => {
        setChosen(item)
        setChanging(false)
    }

    const providers = search.data?.providers ?? []
    const filterValues: SearchFilterValues = { species, categoryId, serviceId, minPrice, maxPrice, minRating, onlyReviewed, maxKm, sortKey, professionalTypeId }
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
    const applied: SearchFilterDraft = { ...filterValues, onlyToday }
    const filterCount = countSearchFilters(applied)
    const filterLabel = filterCount === 0 ? 'Filtros' : filterCount === 1 ? 'Filtros, 1 aplicado' : `Filtros, ${filterCount} aplicados`
    // Só a espécie filtra: aí é certo dizer que ninguém atende aquela espécie no endereço.
    const onlySpecies = filterCount === 1 && !query?.q
    const viewing = openServiceId ? groups.find(group => group.id === openServiceId) ?? null : null
    const groomerItems = viewing ? viewing.providers : filtered
    const listItems = tab === 'servicos' && !viewing ? groups : groomerItems
    const resultKey = `${tab}|${viewing?.id ?? ''}|${onlyToday}|${sortKey}|${minPrice ?? ''}|${maxPrice ?? ''}|${minRating ?? ''}|${onlyReviewed}|${maxKm ?? ''}|${professionalTypeId}|${query?.address ?? ''}|${query?.category_id ?? ''}|${query?.service_id ?? ''}|${query?.species ?? ''}|${query?.q ?? ''}|${filtered.length}|${groups.length}`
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

    const chooseCategory = (id: string) => {
        setCategoryId(id)
        setServiceId('')
    }

    const applyFilters = (value: SearchFilterDraft) => {
        chooseSpecies(value.species)
        setCategoryId(value.categoryId)
        setServiceId(value.serviceId)
        setProfessionalTypeId(value.professionalTypeId)
        setMinPrice(value.minPrice)
        setMaxPrice(value.maxPrice)
        setMinRating(value.minRating)
        setOnlyReviewed(value.onlyReviewed)
        setMaxKm(value.maxKm)
        setSortKey(value.sortKey)
        setOnlyToday(value.onlyToday)
        setOpenServiceId(null)
        setSheetOpen(false)
    }

    const clearFilters = () => applyFilters({ ...DEFAULT_SEARCH_FILTERS, sortKey })

    const isFavorite = (item: CoverageProvider) => favorites[item.provider_id] ?? item.is_favorite === true

    const toggleFavorite = (item: CoverageProvider) => {
        const next = !isFavorite(item)
        setFavorites(current => ({ ...current, [item.provider_id]: next }))
        const request = next ? addFavoriteProvider(item.provider_id) : removeFavoriteProvider(item.provider_id)
        void request.catch(() => setFavorites(current => ({ ...current, [item.provider_id]: !next })))
    }

    const captureLocation = () => {
        void place.capture().then(found => {
            if (found) chooseAddress({ address: found.address, latitude: found.latitude, longitude: found.longitude })
        })
    }

    // SRCH-01: voltar + título; o endereço é uma linha de texto com "· Trocar" logo abaixo do título.
    const header = (
        <View style={[styles.headerRow, { marginLeft: -theme.space[3], paddingTop: theme.space[1], paddingBottom: theme.space[2] }]}>
            <MGIconButton
                accessibilityLabel="Voltar"
                icon={<MGIcon name="chevron-left" size={22} color={theme.colors.text.primary} />}
                onPress={() => navigation.goBack()}
            />
            <View style={styles.headerText}>
                <MGText variant="subheading" accessibilityRole="header" numberOfLines={1}>Quem atende</MGText>
                {chosen ? (
                    <View style={styles.addressRow}>
                        <MGIcon name="map-pin" size={14} color={theme.colors.text.secondary} />
                        <MGText testID="search-address" variant="bodySmall" color="secondary" numberOfLines={1} style={styles.addressText} accessibilityLabel={`Endereço do atendimento: ${chosen.address}`}>
                            {chosen.address}
                        </MGText>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={changing ? 'Fechar troca de endereço' : 'Trocar endereço'}
                            accessibilityState={{ expanded: changing }}
                            aria-expanded={changing}
                            onPress={() => setChanging(current => !current)}
                            style={({ pressed }) => [styles.changeLink, { opacity: pressed ? 0.6 : 1 }]}
                        >
                            <MGText variant="label" color="link">{changing ? '· Fechar' : '· Trocar'}</MGText>
                        </Pressable>
                    </View>
                ) : null}
            </View>
        </View>
    )

    const resultsHeader = query === null ? null : (
        <View testID="search-results-header" style={[styles.resultsHeader, { marginBottom: theme.space[3] }]}>
            <View style={styles.resultsCount}>
                {search.data ? (
                    <>
                        <MGText variant="subheading" accessibilityRole="header" numberOfLines={1}>
                            {tab === 'servicos' && !viewing ? servicesLabel(groups.length) : countLabel(viewing ? viewing.providers.length : filtered.length)}
                        </MGText>
                        <MGText variant="caption" color="secondary" numberOfLines={1}>{tab === 'servicos' && !viewing ? 'Por nome do serviço' : sortLabel(sortKey)}</MGText>
                    </>
                ) : null}
            </View>
            <View role="tablist" accessibilityLabel="Como explorar" style={[styles.segmented, { backgroundColor: theme.colors.border.subtle, borderRadius: theme.radius.md }]}>
                <Segment label="Profissionais" selected={tab === 'profissionais'} onPress={() => { setTab('profissionais'); setOpenServiceId(null) }} />
                <Segment label="Serviços" selected={tab === 'servicos'} onPress={() => setTab('servicos')} />
            </View>
        </View>
    )

    return (
        <MGScreen>
            {header}
            <View style={styles.flex}>
                <ScrollView
                    testID="explorar-scroll"
                    style={styles.flex}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.scroll}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                >
                    {chosen && changing ? (
                        <View testID="search-address-options" style={{ gap: theme.space[2], marginBottom: theme.space[3] }}>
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
                            <CurrentLocationActions status={place.status} onPress={captureLocation} />
                        </View>
                    ) : null}
                    {chosen ? null : (
                        <View style={[styles.addressCard, { backgroundColor: theme.colors.surface.default, borderColor: theme.colors.border.subtle, borderRadius: theme.radius.lg, gap: theme.space[2] }]}>
                            <MGText variant="label">Endereço do atendimento</MGText>
                            <MGText variant="bodySmall" color="secondary">
                                {place.status === 'locating' ? 'Localizando você…' : 'Escolha um endereço para ver quem atende.'}
                            </MGText>
                            {place.status === 'idle' || place.status === 'denied' || place.status === 'unavailable' ? (
                                <CurrentLocationActions status={place.status} onPress={captureLocation} />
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

                    {/* SRCH-02: busca e Filtros na mesma linha. */}
                    <View style={[styles.searchRow, { marginBottom: theme.space[2] }]}>
                        <View style={styles.flex}>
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
                        </View>
                        <FiltersButton label={filterLabel} count={filterCount} expanded={sheetOpen} onPress={() => setSheetOpen(true)} />
                    </View>

                    {/* SRCH-03: "Hoje" primeiro, espécies (plano 074), divisor, Todos e modalidades. Seleção D-04, nunca rosa. */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.categories}>
                        <TodayChip selected={onlyToday} onPress={() => { setOnlyToday(current => !current); setOpenServiceId(null) }} />
                        {SERVICE_SPECIES.map(option => (
                            <FilterPill
                                key={option.value}
                                testID={`search-species-${option.value}`}
                                role="button"
                                icon={option.value}
                                label={option.label}
                                accessibilityLabel={species === option.value ? `${option.label}, selecionado` : option.label}
                                selected={species === option.value}
                                onPress={() => chooseSpecies(species === option.value ? '' : option.value)}
                            />
                        ))}
                        <View style={[styles.chipDivider, { backgroundColor: theme.colors.border.subtle }]} />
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

                    <View style={styles.results}>
                        {resultsHeader}
                        {search.data && search.isFetching ? <View style={styles.refreshing} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color={theme.colors.action.primary} /><MGText variant="caption" color="secondary">Atualizando resultados…</MGText></View> : null}
                        {query === null && !chosen ? null : query !== null && !search.data && search.isPaused && !search.isFetching ? (
                            <MGErrorState message="Não foi possível conectar. Verifique sua internet e tente novamente." onRetry={() => search.refetch()} />
                        ) : !search.data && (search.isFetching || !search.isError) ? (
                            <View style={styles.status} accessibilityLabel="Buscando profissionais">
                                <ActivityIndicator size="small" color={theme.colors.action.primary} />
                                <MGText variant="body" style={styles.message}>Buscando profissionais</MGText>
                            </View>
                        ) : search.isError && !search.data ? (
                            <MGErrorState message={getErrorMessage(search.error)} onRetry={() => search.refetch()} />
                        ) : filtered.length === 0 && species ? (
                            <View testID="search-species-empty">
                                <MGEmptyState
                                    title={onlySpecies
                                        ? `Nenhum profissional atende ${speciesPlural(species)} neste endereço.`
                                        : `Nenhum profissional para ${speciesPlural(species)} com esta busca.`}
                                    description={onlySpecies ? 'A área de cada um define quem aparece.' : 'Ajuste a busca e os filtros, ou veja todas as espécies.'}
                                    actionLabel="Ver todas as espécies"
                                    onAction={() => chooseSpecies('')}
                                />
                                {filterCount > 1 ? (
                                    <MGButton label="Limpar filtros" variant="tertiary" fullWidth={false} style={styles.clearFilters} onPress={clearFilters} />
                                ) : null}
                            </View>
                        ) : filtered.length === 0 ? (
                            <MGEmptyState
                                title="Nenhum profissional encontrado"
                                description={filterCount > 0
                                    ? 'Nenhum profissional atende este endereço. Ajuste ou limpe os filtros; a área de cada um define quem aparece.'
                                    : 'Nenhum profissional atende este endereço. A área de cada um define quem aparece.'}
                                actionLabel={filterCount > 0 ? 'Limpar filtros' : undefined}
                                onAction={filterCount > 0 ? clearFilters : undefined}
                            />
                        ) : tab === 'profissionais' || viewing ? (
                            <>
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
                                {!viewing && filtered.length <= 3 ? (
                                    <MGText variant="caption" color="secondary">Poucos resultados? A área de cada um define quem aparece.</MGText>
                                ) : null}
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
            <SearchFilterSheet
                visible={sheetOpen}
                value={applied}
                categories={categoryOptions}
                categoriesLoading={categories.isLoading}
                categoriesError={categories.isError}
                onRetryCategories={() => { void categories.refetch() }}
                professionalTypes={professionalTypes.data ?? []}
                query={query}
                providers={providers}
                onApply={applyFilters}
                onClose={() => setSheetOpen(false)}
            />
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

/** SRCH-02: Filtros 44 px; com filtro aplicado, borda 2 px text.primary e contador. */
function FiltersButton({ label, count, expanded, onPress }: { label: string, count: number, expanded: boolean, onPress: () => void }) {
    const { colors, radius, fonts, space: gap } = useMGTheme()
    const active = count > 0
    return (
        <Pressable
            testID="search-filters-button"
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ expanded }}
            aria-haspopup="dialog"
            aria-expanded={expanded}
            onPress={onPress}
            style={({ pressed }) => [
                styles.filtersButton,
                {
                    borderRadius: radius.md,
                    borderColor: active ? colors.text.primary : colors.border.subtle,
                    borderWidth: active ? 2 : 1,
                    paddingHorizontal: gap[3] - (active ? 1 : 0),
                    backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
                },
            ]}
        >
            <MGIcon name="sliders-horizontal" size={16} color={colors.text.primary} />
            <MGText variant="label" style={{ color: colors.text.primary, fontFamily: active ? fonts.extrabold : fonts.semibold, fontWeight: 'normal' }}>Filtros</MGText>
            {active ? (
                <View style={[styles.counter, { backgroundColor: colors.text.primary, borderRadius: radius.pill }]}>
                    <MGText variant="caption" style={{ color: colors.surface.default, fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{count}</MGText>
                </View>
            ) : null}
        </Pressable>
    )
}

/**
 * Pílulas da linha de filtros no padrão Apple (pedido do usuário, F-11): selecionada = preenchida em
 * `text.primary` com texto `text.inverse` semibold, sem check nem borda grossa; não selecionada = branca,
 * contorno 1 px `border.subtle` e texto medium. Mesma altura nos dois estados, sem salto de layout.
 */
function FilterPill({ label, icon, selected, onPress, testID, role, accessibilityLabel }: {
    label: string
    icon?: 'zap' | 'dog' | 'cat'
    selected: boolean
    onPress: () => void
    testID?: string
    role: 'switch' | 'button'
    accessibilityLabel: string
}) {
    const { colors, fonts, space: gap } = useMGTheme()
    const ink = selected ? colors.text.inverse : colors.text.primary
    return (
        <Pressable
            testID={testID}
            accessibilityRole={role}
            accessibilityLabel={accessibilityLabel}
            accessibilityState={role === 'switch' ? { checked: selected } : { selected }}
            aria-checked={role === 'switch' ? selected : undefined}
            aria-selected={role === 'button' ? selected : undefined}
            onPress={onPress}
            style={styles.chipTouch}
        >
            {({ pressed }) => (
                <View testID={testID ? `${testID}-box` : undefined} style={[styles.chipBox, {
                    height: control.md.height,
                    borderRadius: control.md.radius,
                    borderWidth: 1,
                    borderColor: selected ? colors.text.primary : colors.border.subtle,
                    paddingHorizontal: gap[3],
                    backgroundColor: selected ? colors.text.primary : pressed ? colors.surface.canvas : colors.surface.default,
                    opacity: selected && pressed ? 0.85 : 1,
                    gap: gap[1],
                }]}>
                    {icon ? <MGIcon name={icon} size={14} color={ink} fill={selected && icon === 'zap' ? ink : 'none'} /> : null}
                    <MGText variant="label" numberOfLines={1} style={{ color: ink, fontFamily: selected ? fonts.semibold : fonts.medium, fontWeight: 'normal' }}>{label}</MGText>
                </View>
            )}
        </Pressable>
    )
}

/** SRCH-03: "Hoje" liga o mesmo `onlyToday` do antigo Switch. */
function TodayChip({ selected, onPress }: { selected: boolean, onPress: () => void }) {
    return <FilterPill testID="search-today-chip" role="switch" accessibilityLabel="Disponíveis hoje" label="Hoje" icon="zap" selected={selected} onPress={onPress} />
}

function CategoryChip({ name, selected, onPress }: { name: string, selected: boolean, onPress: () => void }) {
    return <FilterPill role="button" accessibilityLabel={selected ? `${name}, selecionado` : name} label={name} selected={selected} onPress={onPress} />
}

/**
 * SRCH-05: segmentado Profissionais | Serviços no padrão Apple (F-11): trilho neutro (`border.subtle`) e o
 * segmento ativo como cartão branco com sombra baixa; texto semibold no ativo e medium nos demais.
 */
function Segment({ label, selected, onPress }: { label: string, selected: boolean, onPress: () => void }) {
    const { colors, fonts, radius, space: gap, elevation } = useMGTheme()
    return (
        <Pressable
            role="tab"
            accessibilityRole="tab"
            accessibilityLabel={label}
            aria-selected={selected}
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [styles.segment, {
                paddingHorizontal: gap[3],
                borderRadius: radius.md - 2,
                backgroundColor: selected ? colors.surface.default : 'transparent',
                opacity: pressed && !selected ? 0.7 : 1,
            }, selected ? elevation.low : null]}
        >
            <MGText variant="label" numberOfLines={1} style={{ color: selected ? colors.text.primary : colors.text.secondary, fontFamily: selected ? fonts.semibold : fonts.medium, fontWeight: 'normal' }}>{label}</MGText>
        </Pressable>
    )
}

const styles = StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    headerText: { flex: 1, minWidth: 0 },
    scroll: { paddingBottom: space[6] },
    addressCard: { borderWidth: 1, padding: space[3], marginBottom: space[3] },
    addressRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    addressText: { flexShrink: 1 },
    // Alvo de 44 px sem empurrar a linha: a margem negativa devolve a altura extra.
    changeLink: { minHeight: 44, justifyContent: 'center', paddingRight: space[2], marginVertical: -space[3] },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    filtersButton: { height: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[1] },
    counter: { minWidth: 20, height: 20, paddingHorizontal: space[1], alignItems: 'center', justifyContent: 'center' },
    chipScroll: { flexGrow: 0 },
    categories: { gap: space[2], alignItems: 'center', paddingBottom: space[2] },
    chipTouch: { minHeight: 44, justifyContent: 'center' },
    chipBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    chipDivider: { width: 1, height: 24 },
    resultsHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3] },
    /** Abaixo de ~360 px o contador desce para a própria linha, sem truncar "1 profissional". */
    resultsCount: { flexGrow: 1, flexShrink: 1, minWidth: 128 },
    segmented: { flexDirection: 'row', padding: 2, minHeight: 44 },
    segment: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
    results: { marginTop: space[2], minHeight: 120 },
    serviceCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, padding: space[4], marginBottom: space[2] },
    backLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: space[1], marginBottom: space[2] },
    status: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
    refreshing: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] },
    message: { textAlign: 'center' },
    clearFilters: { alignSelf: 'center' },
})
