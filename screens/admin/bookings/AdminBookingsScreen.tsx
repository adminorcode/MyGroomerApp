import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import type { StackScreenProps } from '@react-navigation/stack'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  MGButton,
  MGCard,
  MGChip,
  MGDataTable,
  MGFilterBar,
  MGFilterBarItem,
  MGEmptyState,
  MGErrorState,
  MGIcon,
  MGScreen,
  MGText,
  MGTextField,
} from '../../../design-system/components'
import type { MGDataTableColumn } from '../../../design-system/components'
import { BookingStatusBadge } from '../../../design-system/patterns'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import type { AdminBookingsStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import {
  ADMIN_BOOKINGS_PAGE_SIZE,
  AdminBookingListItem,
  listAdminBookings,
} from '../../../services/adminBookings.service'
import { getErrorMessage } from '../../../utils/error'
import { formatMoney } from '../../../utils/formatMoney'
import AdminDateField from './AdminDateField'
import {
  SEARCH_MAX,
  STATUS_OPTIONS,
  countLabel,
  filtersFromParams,
  formatAdminDateTime,
  hasActiveFilters,
  isoToBrDate,
  maskBrDate,
  readPeriod,
} from './adminBookingsModel'

type Props = StackScreenProps<AdminBookingsStackParamList, 'AdminBookings'>

const SEARCH_DELAY_MS = 350

/** Texto do campo de data a partir da URL: data válida em dd/mm/aaaa; valor inválido aparece mascarado, com erro. */
const fieldFromParam = (value: string | undefined) => (value ? isoToBrDate(value) ?? maskBrDate(value) : '')

/**
 * Épico 060, ticket 064 — Atendimentos da área de admin. Lista de todos os profissionais, filtros de
 * status, período e nome na URL (sobrevivem ao recarregar) e paginação. Só leitura (D10, AC-04).
 */
export default function AdminBookingsScreen({ navigation, route }: Props) {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const scrollRef = useRef<ScrollView>(null)
  const params = route.params
  const filters = useMemo(() => filtersFromParams(params), [params])

  const [search, setSearch] = useState(filters.q ?? '')
  const [fromText, setFromText] = useState(fieldFromParam(params?.de))
  const [toText, setToText] = useState(fieldFromParam(params?.ate))
  const [touched, setTouched] = useState({ from: false, to: false })
  const period = readPeriod(fromText, toText, touched)

  // URL → campos (voltar/avançar do navegador, "Limpar filtros").
  useEffect(() => {
    setSearch(current => (current.trim() === (params?.busca ?? '').trim() ? current : params?.busca ?? ''))
  }, [params?.busca])
  useEffect(() => {
    setFromText(current => (current && readPeriod(current, '', { from: false, to: false }).fromIso === params?.de ? current : fieldFromParam(params?.de)))
  }, [params?.de])
  useEffect(() => {
    setToText(current => (current && readPeriod('', current, { from: false, to: false }).toIso === params?.ate ? current : fieldFromParam(params?.ate)))
  }, [params?.ate])

  // Campos → URL. Busca com espera curta; período só quando válido (inválido não filtra).
  useEffect(() => {
    const term = search.trim().slice(0, SEARCH_MAX)
    if (term === (filters.q ?? '')) return
    const timer = setTimeout(() => navigation.setParams({ busca: term || undefined, pagina: undefined }), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search, filters.q, navigation])
  useEffect(() => {
    if (!period.valid) return
    const de = period.fromIso ?? undefined
    const ate = period.toIso ?? undefined
    if (de === params?.de && ate === params?.ate) return
    navigation.setParams({ de, ate, pagina: undefined })
  }, [period.valid, period.fromIso, period.toIso, params?.de, params?.ate, navigation])

  const query = useQuery({
    queryKey: ['admin-bookings', filters],
    queryFn: () => listAdminBookings(filters),
    placeholderData: keepPreviousData,
  })
  const data = query.data
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const active = hasActiveFilters(filters)
  const updating = query.isFetching && query.isPlaceholderData

  const goToPage = (page: number) => {
    navigation.setParams({ pagina: page > 1 ? String(page) : undefined })
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }
  const clearFilters = () => {
    setSearch('')
    setFromText('')
    setToText('')
    setTouched({ from: false, to: false })
    navigation.setParams({ status: undefined, de: undefined, ate: undefined, busca: undefined, pagina: undefined })
  }

  const statusChips = (
    <View role="radiogroup" aria-labelledby="admin-bookings-status-label" style={[wide ? styles.wrap : styles.row, { gap: space[2] }]}>
      {[{ value: undefined, label: 'Todos' }, ...STATUS_OPTIONS].map(option => (
        <MGChip
          key={option.label}
          label={option.label}
          size="sm"
          accessibilityRole="radio"
          selected={filters.status === option.value}
          onPress={() => navigation.setParams({ status: option.value, pagina: undefined })}
          testID={`admin-bookings-status-${option.value ?? 'all'}`}
        />
      ))}
    </View>
  )

  const clearButton = (
    <MGButton
      label="Limpar filtros"
      variant="tertiary"
      size="sm"
      fullWidth={false}
      iconLeft={<MGIcon name="x" size={16} color={colors.action.link} />}
      onPress={clearFilters}
      testID="admin-bookings-clear"
    />
  )

  const results = () => {
    if (query.isPending) {
      return (
        <View testID="admin-bookings-loading" accessibilityRole="progressbar" accessibilityLabel="Carregando atendimentos" style={[styles.centerRow, { gap: space[2], paddingVertical: space[6] }]}>
          <ActivityIndicator color={colors.action.primary} />
          <MGText variant="body" color="secondary">Carregando atendimentos…</MGText>
        </View>
      )
    }
    if (query.isError || !data) {
      return (
        <MGCard testID="admin-bookings-error">
          <MGErrorState message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />
        </MGCard>
      )
    }
    if (data.items.length === 0) {
      const pastEnd = data.total > 0
      return (
        <MGCard testID="admin-bookings-empty">
          <MGEmptyState
            title={pastEnd ? 'Esta página não tem atendimentos' : 'Nenhum atendimento encontrado'}
            description={pastEnd
              ? 'A lista mudou ou a página não existe mais.'
              : active
                ? 'Nenhum pedido corresponde aos filtros. Ajuste ou limpe os filtros.'
                : 'Os pedidos do beta aparecem aqui assim que forem feitos.'}
            actionLabel={pastEnd ? 'Ir para a primeira página' : active ? 'Limpar filtros' : undefined}
            onAction={pastEnd ? () => goToPage(1) : active ? clearFilters : undefined}
          />
        </MGCard>
      )
    }
    if (desktop) {
      return (
        <MGDataTable
          testID="admin-bookings-table"
          label="Atendimentos"
          columns={bookingColumns}
          rows={data.items}
          rowKey={item => item.id}
          rowTestID={() => 'admin-booking-row'}
          rowLabel={item => `${item.service_name ?? 'Serviço sem nome'}, ${formatAdminDateTime(item.scheduled_at)}. Abrir detalhes`}
          onRowPress={item => navigation.navigate('AdminBookingDetail', { bookingId: item.id })}
          dimmed={updating}
        />
      )
    }
    return (
      <View role="list" aria-label="Atendimentos" style={{ gap: space[3], opacity: updating ? 0.6 : 1 }}>
        {data.items.map(item => (
          <View key={item.id} role="listitem">
            <BookingRow item={item} onPress={() => navigation.navigate('AdminBookingDetail', { bookingId: item.id })} />
          </View>
        ))}
      </View>
    )
  }

  return (
    <MGScreen width="wide" scrollable scrollRef={scrollRef} contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      <View testID="admin-bookings" style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Atendimentos</MGText>
        <MGText variant="body" color="secondary">
          Pedidos de todos os profissionais, do atendimento mais recente para o mais antigo. Só consulta: nada aqui altera um atendimento.
        </MGText>
      </View>

      {desktop ? (
        <View style={{ gap: space[3] }}>
          <MGFilterBar
            label="Filtros de atendimentos"
            testID="admin-bookings-filters"
            trailing={active || fromText || toText || search ? clearButton : undefined}
          >
            <MGFilterBarItem>
              <MGTextField
                label="Buscar por nome"
                icon="search"
                value={search}
                onChangeText={setSearch}
                placeholder="Tutor ou profissional"
                maxLength={SEARCH_MAX}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="search"
                testID="admin-bookings-search"
                compact
              />
            </MGFilterBarItem>
            <MGFilterBarItem width={176}>
              <AdminDateField
                label="Atendimento de"
                value={fromText}
                error={period.fromError}
                onChangeText={setFromText}
                onBlur={() => setTouched(current => ({ ...current, from: true }))}
                testID="admin-bookings-from"
              />
            </MGFilterBarItem>
            <MGFilterBarItem width={176}>
              <AdminDateField
                label="Até"
                value={toText}
                error={period.toError}
                onChangeText={setToText}
                onBlur={() => setTouched(current => ({ ...current, to: true }))}
                testID="admin-bookings-to"
              />
            </MGFilterBarItem>
          </MGFilterBar>
          <View style={[styles.rowTop, { gap: space[3] }]}>
            <MGText variant="label" nativeID="admin-bookings-status-label" style={{ paddingTop: space[1] + space[0.5] }}>Status</MGText>
            <View style={styles.flex}>{statusChips}</View>
          </View>
        </View>
      ) : (
      <MGCard testID="admin-bookings-filters">
        <View role="group" aria-label="Filtros de atendimentos" style={{ gap: space[4] }}>
          <MGTextField
            label="Buscar por nome"
            icon="search"
            value={search}
            onChangeText={setSearch}
            placeholder="Tutor ou profissional"
            maxLength={SEARCH_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="search"
            testID="admin-bookings-search"
            compact
          />

          <View style={{ gap: space[2] }}>
            <MGText variant="label" nativeID="admin-bookings-status-label">Status</MGText>
            {/* Web larga: os chips quebram em linhas. Celular: uma linha rolável (o chip cortado na borda indica que há mais). */}
            {wide ? statusChips : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="admin-bookings-status-scroll">
                {statusChips}
              </ScrollView>
            )}
          </View>

          <View style={{ gap: space[2] }}>
            <MGText variant="label">Período do atendimento</MGText>
            <View style={[styles.rowTop, { gap: space[3] }]}>
              <View style={styles.flex}>
                <AdminDateField
                  label="De"
                  value={fromText}
                  error={period.fromError}
                  onChangeText={setFromText}
                  onBlur={() => setTouched(current => ({ ...current, from: true }))}
                  testID="admin-bookings-from"
                />
              </View>
              <View style={styles.flex}>
                <AdminDateField
                  label="Até"
                  value={toText}
                  error={period.toError}
                  onChangeText={setToText}
                  onBlur={() => setTouched(current => ({ ...current, to: true }))}
                  testID="admin-bookings-to"
                />
              </View>
            </View>
          </View>

          {active || fromText || toText || search ? (
            <View style={styles.start}>{clearButton}</View>
          ) : null}
        </View>
      </MGCard>
      )}

      <View style={{ gap: space[3] }}>
        {data && data.total > 0 ? (
          <View style={[styles.rowBetween, { gap: space[2] }]}>
            <MGText variant="label" testID="admin-bookings-count" accessibilityLiveRegion="polite" aria-live="polite">
              {`${countLabel(data.total)} · página ${data.page} de ${totalPages}`}
            </MGText>
            {updating ? (
              <View testID="admin-bookings-updating" style={[styles.row, { gap: space[1] }]} accessibilityLabel="Atualizando a lista">
                <ActivityIndicator size="small" color={colors.action.primary} />
                <MGText variant="caption" color="secondary">Atualizando…</MGText>
              </View>
            ) : null}
          </View>
        ) : null}

        {results()}

        {data && data.total > ADMIN_BOOKINGS_PAGE_SIZE ? (
          <View testID="admin-bookings-pagination" role="navigation" aria-label="Paginação" style={[styles.pager, { gap: space[2] }]}>
            <MGButton
              label="Anterior"
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={data.page <= 1 || updating}
              iconLeft={<MGIcon name="chevron-left" size={16} color={data.page <= 1 ? colors.state.disabledText : colors.text.primary} />}
              onPress={() => goToPage(data.page - 1)}
              testID="admin-bookings-prev"
            />
            <MGText variant="bodySmall" color="secondary">{`${data.page} de ${totalPages}`}</MGText>
            <MGButton
              label="Próxima"
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={data.page >= totalPages || updating}
              iconRight={<MGIcon name="chevron-right" size={16} color={data.page >= totalPages ? colors.state.disabledText : colors.text.primary} />}
              onPress={() => goToPage(data.page + 1)}
              testID="admin-bookings-next"
            />
          </View>
        ) : null}
      </View>
    </MGScreen>
  )
}

const statusLabelOf = (item: AdminBookingListItem) => STATUS_OPTIONS.find(option => option.value === item.booking_status)?.label ?? item.booking_status

/** Abaixo desta largura de tabela, data e serviço dividem uma célula, assim como tutor e profissional. */
const BOOKING_TABLE_COMPACT = 1000

const customerOf = (item: AdminBookingListItem) => item.customer_name ?? 'Tutor removido'
const providerOf = (item: AdminBookingListItem) => item.provider_name ?? 'Profissional removido'
const serviceOf = (item: AdminBookingListItem) => item.service_name ?? 'Serviço sem nome'
const priceOf = (item: AdminBookingListItem) => (item.price == null ? 'Sem valor' : formatMoney(item.price))

/** 071: colunas da tabela no computador. Os testIDs das células são os mesmos dos cartões (specs do 064). */
const bookingColumns = (tableWidth: number): MGDataTableColumn<AdminBookingListItem>[] => tableWidth >= BOOKING_TABLE_COMPACT ? BOOKING_COLUMNS : BOOKING_COLUMNS_COMPACT

const BOOKING_COLUMNS_COMPACT: MGDataTableColumn<AdminBookingListItem>[] = [
  {
    key: 'when', header: 'Atendimento', flex: 1,
    render: item => (
      <View style={{ gap: 2 }}>
        <MGText variant="label" numberOfLines={1} testID="admin-booking-row-service">{serviceOf(item)}</MGText>
        <MGText variant="caption" color="secondary" testID="admin-booking-row-date">{formatAdminDateTime(item.scheduled_at)}</MGText>
      </View>
    ),
  },
  {
    key: 'people', header: 'Tutor e profissional', flex: 1.2,
    render: item => (
      <View style={{ gap: 2 }}>
        <MGText variant="bodySmall" numberOfLines={1} testID="admin-booking-row-customer">{customerOf(item)}</MGText>
        <MGText variant="caption" color="secondary" numberOfLines={1} testID="admin-booking-row-provider">{providerOf(item)}</MGText>
      </View>
    ),
  },
  { key: 'status', header: 'Status', width: 196, render: item => <BookingStatusBadge status={item.booking_status} /> },
  { key: 'price', header: 'Valor', width: 104, align: 'right', cellTestID: 'admin-booking-row-price', render: item => <MGText variant="label">{priceOf(item)}</MGText> },
]

const BOOKING_COLUMNS: MGDataTableColumn<AdminBookingListItem>[] = [
  { key: 'date', header: 'Data e hora', width: 168, cellTestID: 'admin-booking-row-date', render: item => <MGText variant="bodySmall">{formatAdminDateTime(item.scheduled_at)}</MGText> },
  { key: 'service', header: 'Serviço', flex: 1.4, cellTestID: 'admin-booking-row-service', render: item => <MGText variant="label" numberOfLines={1}>{item.service_name ?? 'Serviço sem nome'}</MGText> },
  { key: 'customer', header: 'Tutor', flex: 1.2, cellTestID: 'admin-booking-row-customer', render: item => <MGText variant="bodySmall" numberOfLines={1}>{item.customer_name ?? 'Tutor removido'}</MGText> },
  { key: 'provider', header: 'Profissional', flex: 1.2, cellTestID: 'admin-booking-row-provider', render: item => <MGText variant="bodySmall" numberOfLines={1}>{item.provider_name ?? 'Profissional removido'}</MGText> },
  { key: 'status', header: 'Status', width: 224, render: item => <BookingStatusBadge status={item.booking_status} /> },
  { key: 'price', header: 'Valor', width: 120, align: 'right', cellTestID: 'admin-booking-row-price', render: item => <MGText variant="label">{item.price == null ? 'Sem valor' : formatMoney(item.price)}</MGText> },
]

function BookingRow({ item, onPress }: { item: AdminBookingListItem; onPress: () => void }) {
  const { colors, space } = useMGTheme()
  const when = formatAdminDateTime(item.scheduled_at)
  const service = item.service_name ?? 'Serviço sem nome'
  const customer = item.customer_name ?? 'Tutor removido'
  const provider = item.provider_name ?? 'Profissional removido'
  const price = item.price == null ? 'Sem valor' : formatMoney(item.price)
  const status = statusLabelOf(item)

  return (
    <MGCard
      testID="admin-booking-row"
      onPress={onPress}
      accessibilityLabel={`${service}, ${when}. Tutor: ${customer}. Profissional: ${provider}. ${status}. ${price}. Abrir detalhes`}
    >
      <View style={{ gap: space[2] }}>
        <View style={[styles.rowBetween, { gap: space[2] }]}>
          <View style={[styles.row, styles.shrink, { gap: space[1] }]}>
            <MGIcon name="calendar-days" size={16} color={colors.text.secondary} />
            <MGText variant="bodySmall" color="secondary" testID="admin-booking-row-date">{when}</MGText>
          </View>
          <BookingStatusBadge status={item.booking_status} />
        </View>
        <View style={[styles.rowBetween, { gap: space[3] }]}>
          <MGText variant="title" style={styles.shrink} testID="admin-booking-row-service">{service}</MGText>
          <MGText variant="title" testID="admin-booking-row-price">{price}</MGText>
        </View>
        <View style={{ gap: space[0.5] }}>
          <MGText variant="bodySmall" testID="admin-booking-row-customer">
            <MGText variant="bodySmall" color="secondary">Tutor: </MGText>{customer}
          </MGText>
          <MGText variant="bodySmall" testID="admin-booking-row-provider">
            <MGText variant="bodySmall" color="secondary">Profissional: </MGText>{provider}
          </MGText>
        </View>
      </View>
    </MGCard>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  centerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  start: { alignItems: 'flex-start' },
})
