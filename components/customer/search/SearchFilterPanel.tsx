import { ReactNode, useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MGButton, MGChip, MGDisclosureChevron, MGErrorState, MGIcon, MGIconButton, MGSheetScrim, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useReduceMotion } from '../../../design-system/theme/useReduceMotion'
import { space } from '../../../design-system/tokens'
import { useGetAllServices } from '../../../hooks/useServices'
import { useCoverageSearch } from '../../../hooks/useProviders'
import { CoverageProvider, CoverageSearchParams } from '../../../types/provider.types'
import { SERVICE_SPECIES } from '../../../utils/serviceSpecies'
import FilterSlider, { RangeFilterSlider } from './FilterSlider'
import {
  DEFAULT_SEARCH_FILTERS,
  filterSearchProviders,
  maskFilterPrice,
  parseFilterPrice,
  priceFieldText,
  SEARCH_SORTS,
  SearchFilterDraft,
} from './searchFilters'

type Option = { id: string, name: string }
type Row = 'tipo' | 'modalidade' | 'servico'
type Props = {
  visible: boolean
  /** Filtros aplicados hoje; a folha trabalha num rascunho copiado a cada abertura. */
  value: SearchFilterDraft
  categories: Option[]
  categoriesLoading: boolean
  categoriesError: boolean
  onRetryCategories: () => void
  professionalTypes: Option[]
  /** Busca aplicada e seus profissionais: base para contar "Ver N profissionais" sem aplicar. */
  query: CoverageSearchParams | null
  providers: CoverageProvider[]
  onApply: (value: SearchFilterDraft) => void
  onClose: () => void
}

const PRICES: [string, number | null, number | null][] = [['Qualquer preço', null, null], ['até R$ 80', null, 80], ['R$ 80–120', 80, 120], ['R$ 120+', 120, null]]
const RATINGS: [string, number | null][] = [['Qualquer avaliação', null], ['4,0+', 4], ['4,5+', 4.5], ['5,0', 5]]
const RADII: [string, number | null][] = [['Até 2 km', 2], ['Até 5 km', 5], ['Até 10 km', 10], ['Sem limite', null]]
const WIDE = 768

function professionalsLabel(count: number) {
  return count === 1 ? '1 profissional' : `${count} profissionais`
}

/**
 * Folha "Filtros" da busca (plano 056, SRCH-04): ordenar, espécie, distância, preço, avaliação, tipo, modalidade e serviço
 * num rascunho. Nada muda na lista antes de "Ver N profissionais"; fechar descarta o rascunho.
 * Celular: folha inferior. Largura ≥ 768: diálogo centralizado.
 */
export default function SearchFilterSheet({ visible, value, categories, categoriesLoading, categoriesError, onRetryCategories, professionalTypes, query, providers, onApply, onClose }: Props) {
  const theme = useMGTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const wide = width >= WIDE
  const reduceMotion = useReduceMotion()
  const [draft, setDraft] = useState<SearchFilterDraft>({ ...value })
  const [minimum, setMinimum] = useState(priceFieldText(value.minPrice))
  const [maximum, setMaximum] = useState(priceFieldText(value.maxPrice))
  const [openRow, setOpenRow] = useState<Row | null>(null)

  // Cada abertura parte dos filtros aplicados: o que ficou no rascunho anterior foi descartado ao fechar.
  useEffect(() => {
    if (!visible) return
    setDraft({ ...value })
    setMinimum(priceFieldText(value.minPrice))
    setMaximum(priceFieldText(value.maxPrice))
    setOpenRow(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  // Web: Esc fecha a folha (e descarta o rascunho) mesmo com o foco num slider ou campo.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible, onClose])

  const services = useGetAllServices(visible ? draft.categoryId || undefined : undefined)
  const parsedMin = parseFilterPrice(minimum)
  const parsedMax = parseFilterPrice(maximum)
  const invalidPrice = 'Informe um preço válido, usando vírgula para centavos.'
  const minError = parsedMin === 'invalid' ? invalidPrice : undefined
  const maxError = parsedMax === 'invalid'
    ? invalidPrice
    : typeof parsedMin === 'number' && typeof parsedMax === 'number' && parsedMin > parsedMax
      ? 'O preço mínimo não pode ser maior que o máximo.' : undefined
  const priceError = minError ?? maxError
  const minPrice = typeof parsedMin === 'number' ? parsedMin : null
  const maxPrice = typeof parsedMax === 'number' ? parsedMax : null
  const next: SearchFilterDraft = { ...draft, minPrice, maxPrice }

  // Contagem do rascunho: os filtros locais rodam sobre a lista atual; espécie/modalidade/serviço novos pedem a mesma busca à API.
  const sameQuery = !query || ((draft.species || undefined) === query.species && (draft.categoryId || undefined) === query.category_id && (draft.serviceId || undefined) === query.service_id)
  const preview = useCoverageSearch(visible && query && !sameQuery ? { ...query, species: draft.species || undefined, category_id: draft.categoryId || undefined, service_id: draft.serviceId || undefined } : null)
  const base = sameQuery ? providers : preview.data?.providers
  const typeName = professionalTypes.find(type => type.id === draft.professionalTypeId)?.name
  const count = base && !priceError ? filterSearchProviders(base, next, draft.onlyToday, typeName).length : null
  const applyLabel = count != null ? `Ver ${professionalsLabel(count)}` : 'Ver profissionais'

  const setPrice = (min: number | null, max: number | null) => {
    setMinimum(priceFieldText(min))
    setMaximum(priceFieldText(max))
  }
  const clear = () => {
    setDraft({ ...DEFAULT_SEARCH_FILTERS })
    setPrice(null, null)
    setOpenRow(null)
  }
  const apply = () => {
    if (priceError) return
    onApply(next)
  }
  const lower = minPrice != null ? Math.min(minPrice, 300) : 0
  const upper = maxPrice != null ? Math.min(maxPrice, 300) : 300
  const toggleRow = (row: Row) => setOpenRow(current => current === row ? null : row)
  const nameOf = (list: Option[], id: string, fallback: string) => list.find(item => item.id === id)?.name ?? fallback
  const serviceOptions = (services.data ?? []) as Option[]

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { justifyContent: wide ? 'center' : 'flex-end', padding: wide ? theme.space[6] : 0 }]}>
        <MGSheetScrim visible={visible} />
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          testID="search-filter-sheet"
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          accessibilityLabel="Filtros"
          style={[
            styles.sheet,
            {
              maxHeight: wide ? '88%' : '92%',
              maxWidth: wide ? 560 : 720,
              backgroundColor: theme.colors.surface.default,
              borderTopLeftRadius: theme.radius.xl,
              borderTopRightRadius: theme.radius.xl,
              borderBottomLeftRadius: wide ? theme.radius.xl : 0,
              borderBottomRightRadius: wide ? theme.radius.xl : 0,
            },
            wide ? theme.elevation.low : null,
          ]}
        >
          {wide ? null : (
            <View style={{ alignItems: 'center', paddingTop: theme.space[2] }}>
              <View style={{ width: 40, height: 4, borderRadius: theme.radius.pill, backgroundColor: theme.colors.border.subtle }} />
            </View>
          )}
          <View style={[styles.header, { paddingLeft: theme.space[4], paddingRight: theme.space[2], paddingTop: theme.space[2], borderBottomColor: theme.colors.border.subtle }]}>
            <MGText variant="subheading" accessibilityRole="header" style={styles.flex}>Filtros</MGText>
            <MGIconButton accessibilityLabel="Fechar filtros" icon={<MGIcon name="x" size={20} color={theme.colors.text.primary} />} onPress={onClose} />
          </View>

          <ScrollView testID="search-filter-scroll" style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: theme.space[4], paddingTop: theme.space[3], paddingBottom: theme.space[4], gap: theme.space[5] }}>
            <Section title="Ordenar por">
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Ordenar por">
                {SEARCH_SORTS.map(option => <Choice key={option.id} label={option.name} selected={draft.sortKey === option.id} onPress={() => setDraft({ ...draft, sortKey: option.id })} />)}
              </View>
            </Section>

            <Section title="Espécie">
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Espécie">
                <Choice label="Todas" selected={!draft.species} onPress={() => setDraft({ ...draft, species: '' })} />
                {SERVICE_SPECIES.map(option => <Choice key={option.value} label={option.label} selected={draft.species === option.value} onPress={() => setDraft({ ...draft, species: option.value })} />)}
              </View>
            </Section>

            <Section title="Distância">
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Limite de distância">
                {RADII.map(([label, km]) => <Choice key={label} label={label} selected={draft.maxKm === km} onPress={() => setDraft({ ...draft, maxKm: km })} />)}
              </View>
              <FilterSlider label="Raio em quilômetros" value={draft.maxKm ?? 20} minimumValue={0} maximumValue={20} step={1} onValueChange={maxKm => setDraft({ ...draft, maxKm })} />
              <View style={styles.between}>
                <MGText variant="caption" color="secondary">0 km</MGText>
                <MGText variant="caption" color="secondary">{draft.maxKm == null ? 'Sem limite' : `Até ${draft.maxKm} km`}</MGText>
                <MGText variant="caption" color="secondary">20 km</MGText>
              </View>
              <MGText variant="caption" color="secondary">Distância até o endereço do atendimento. O profissional também precisa atender esse endereço dentro do próprio raio.</MGText>
            </Section>

            <Section title="Preço">
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Faixas de preço">
                {PRICES.map(([label, min, max]) => <Choice key={label} label={label} selected={minPrice === min && maxPrice === max && !priceError} onPress={() => setPrice(min, max)} />)}
              </View>
              <RangeFilterSlider label="Preço" lowerValue={lower} upperValue={Math.max(lower, upper)} minimumValue={0} maximumValue={300} step={5}
                onLowerValueChange={number => setMinimum(number === 0 ? '' : maskFilterPrice(String(number)))}
                onUpperValueChange={number => setMaximum(number === 300 ? '' : maskFilterPrice(String(number)))} />
              <View style={styles.between}><MGText variant="caption" color="secondary">R$ 0</MGText><MGText variant="caption" color="secondary">R$ 300+</MGText></View>
              <View style={styles.fields}>
                <View style={styles.flex}>
                  <MGTextField compact label="Mín." accessibilityLabel="Preço mínimo" placeholder="Sem mínimo" keyboardType="decimal-pad" inputMode="decimal"
                    value={minimum} onChangeText={text => setMinimum(maskFilterPrice(text))} maxLength={18} error={minError} />
                </View>
                <View style={styles.flex}>
                  <MGTextField compact label="Máx." accessibilityLabel="Preço máximo" placeholder="Sem máximo" keyboardType="decimal-pad" inputMode="decimal"
                    value={maximum} onChangeText={text => setMaximum(maskFilterPrice(text))} maxLength={18} error={maxError} />
                </View>
              </View>
            </Section>

            <Section title="Avaliação">
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Nota mínima">
                {RATINGS.map(([label, rating]) => <Choice key={label} label={label} selected={draft.minRating === rating} onPress={() => setDraft({ ...draft, minRating: rating })} />)}
              </View>
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel="Somente com avaliações"
                accessibilityState={{ checked: draft.onlyReviewed }}
                aria-checked={draft.onlyReviewed}
                onPress={() => setDraft({ ...draft, onlyReviewed: !draft.onlyReviewed })}
                style={({ pressed }) => [styles.switchRow, { borderRadius: theme.radius.md, backgroundColor: pressed ? theme.colors.surface.canvas : theme.colors.surface.default }]}
              >
                <MGText variant="label" style={styles.flex}>Somente com avaliações</MGText>
                <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
                  style={{ width: 48, height: 28, padding: theme.space[0.5], borderRadius: theme.radius.pill, backgroundColor: draft.onlyReviewed ? theme.colors.text.primary : theme.colors.border.control, alignItems: draft.onlyReviewed ? 'flex-end' : 'flex-start', justifyContent: 'center' }}>
                  <View style={{ width: 24, height: 24, borderRadius: theme.radius.pill, backgroundColor: theme.colors.surface.default }} />
                </View>
              </Pressable>
            </Section>

            <View style={[styles.rows, { borderTopColor: theme.colors.border.subtle }]}>
              <OptionRow title="Tipo de profissional" value={nameOf(professionalTypes, draft.professionalTypeId, 'Todos')} open={openRow === 'tipo'} onPress={() => toggleRow('tipo')}>
                <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Tipo de profissional">
                  <Choice label="Todos" selected={!draft.professionalTypeId} onPress={() => setDraft({ ...draft, professionalTypeId: '' })} />
                  {professionalTypes.map(option => <Choice key={option.id} label={option.name} selected={draft.professionalTypeId === option.id} onPress={() => setDraft({ ...draft, professionalTypeId: option.id })} />)}
                </View>
              </OptionRow>
              <OptionRow title="Modalidade" value={nameOf(categories, draft.categoryId, 'Todas')} open={openRow === 'modalidade'} onPress={() => toggleRow('modalidade')}>
                <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Modalidade">
                  <Choice label="Todas" selected={!draft.categoryId} onPress={() => setDraft({ ...draft, categoryId: '', serviceId: '' })} />
                  {categories.map(option => <Choice key={option.id} label={option.name} selected={draft.categoryId === option.id} onPress={() => setDraft({ ...draft, categoryId: option.id, serviceId: '' })} />)}
                </View>
                {categoriesLoading ? <MGText variant="bodySmall" color="secondary">Carregando modalidades…</MGText> : null}
                {categoriesError ? <MGErrorState message="Não foi possível carregar as modalidades." onRetry={onRetryCategories} /> : null}
              </OptionRow>
              <OptionRow title="Serviço" value={nameOf(serviceOptions, draft.serviceId, draft.serviceId ? 'Selecionado' : 'Todos')} open={openRow === 'servico'} onPress={() => toggleRow('servico')}>
                <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Serviço">
                  <Choice label="Todos os serviços" selected={!draft.serviceId} onPress={() => setDraft({ ...draft, serviceId: '' })} />
                  {serviceOptions.map(option => <Choice key={option.id} label={option.name} selected={draft.serviceId === option.id} onPress={() => setDraft({ ...draft, serviceId: draft.serviceId === option.id ? '' : option.id })} />)}
                </View>
                {services.isLoading ? <MGText variant="bodySmall" color="secondary">Carregando serviços…</MGText> : null}
                {services.isError ? <MGErrorState message="Não foi possível carregar os serviços." onRetry={() => { void services.refetch() }} /> : null}
              </OptionRow>
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.colors.border.subtle, paddingHorizontal: theme.space[4], paddingTop: theme.space[3], paddingBottom: theme.space[3] + insets.bottom }]}>
            <MGButton label="Limpar" variant="secondary" fullWidth={false} style={styles.clear} onPress={clear} />
            <MGButton
              label={applyLabel}
              accessibilityLabel={applyLabel}
              fullWidth={false}
              style={styles.flex}
              loading={count == null && !priceError && preview.isFetching}
              disabled={Boolean(priceError)}
              onPress={apply}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

function Section({ title, children }: { title: string, children: ReactNode }) {
  const { space: gap } = useMGTheme()
  return (
    <View style={{ gap: gap[2] }}>
      <MGText variant="label" accessibilityRole="header">{title}</MGText>
      {children}
    </View>
  )
}

function OptionRow({ title, value, open, onPress, children }: { title: string, value: string, open: boolean, onPress: () => void, children: ReactNode }) {
  const { colors, space: gap } = useMGTheme()
  return (
    <View style={[styles.row, { borderBottomColor: colors.border.subtle }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${value}`}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={onPress}
        style={({ pressed }) => [styles.rowButton, { backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
      >
        <MGText variant="label" style={styles.flex}>{title}</MGText>
        <MGText variant="bodySmall" color="secondary" numberOfLines={1} style={styles.rowValue}>{value}</MGText>
        <MGDisclosureChevron expanded={open} size={18} color={colors.text.primary} />
      </Pressable>
      {open ? <View style={{ gap: gap[2], paddingBottom: gap[3] }}>{children}</View> : null}
    </View>
  )
}

function Choice({ label, selected, onPress }: { label: string, selected: boolean, onPress: () => void }) {
  return (
    <MGChip
      accessibilityRole="radio"
      label={label}
      accessibilityLabel={selected ? `${label}, selecionado` : label}
      selected={selected}
      onPress={onPress}
    />
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  sheet: { width: '100%', overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], borderBottomWidth: 1, paddingBottom: space[1] },
  body: { flexShrink: 1 },
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] },
  fields: { flexDirection: 'row', gap: space[3] },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: space[1] },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 48, paddingVertical: space[1] },
  rows: { borderTopWidth: 1 },
  row: { borderBottomWidth: 1 },
  rowButton: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 52 },
  rowValue: { maxWidth: '45%' },
  footer: { flexDirection: 'row', gap: space[2], borderTopWidth: 1 },
  clear: { minWidth: 112 },
})
