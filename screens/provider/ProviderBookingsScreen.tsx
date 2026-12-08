import { useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { MGButton, MGChip, MGDisclosure, MGDisclosureChevron, MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { AgendaAppointmentCard } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useCreateAgendaBlock, useDeleteAgendaBlock, useProviderAgenda } from '../../hooks/useAgenda'
import { ProviderBookingsStackParamList } from '../../navigation/types'
import { BookingStatus } from '../../types/booking.types'
import { AgendaAppointment, AgendaInterval } from '../../types/agenda.types'
import { getErrorMessage } from '../../utils/error'
import BlockTimeSheet from './BlockTimeSheet'
import {
  AgendaFilter,
  AgendaView,
  agendaSummary,
  clockInSaoPaulo,
  dayHeading,
  initialBlockDate,
  pendingLabel,
  periodWindow,
  saoPauloDate,
  visitLabel,
} from './agendaPeriod'

type Props = {
  navigation: StackNavigationProp<ProviderBookingsStackParamList, 'ProviderBookings'>
}

const VIEWS: { id: AgendaView, label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mês' },
]

const FILTERS: { id: AgendaFilter, label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'pending_confirmation', label: 'Pendente' },
  { id: 'confirmed', label: 'Confirmado' },
  { id: 'en_route', label: 'Em deslocamento' },
]

type Row =
  | { key: string, at: string, kind: 'appointment', appointment: AgendaAppointment }
  | { key: string, at: string, kind: 'block', interval: AgendaInterval }
  | { key: string, at: string, kind: 'manual', interval: AgendaInterval }

export default function ProviderBookingsScreen({ navigation }: Props) {
  const { colors, space, radius, fonts } = useMGTheme()
  const kpiStyle = { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.support.strong, fontVariant: ['tabular-nums' as const] }
  const [view, setView] = useState<AgendaView>('today')
  const [filter, setFilter] = useState<AgendaFilter>('all')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [blockError, setBlockError] = useState<string | null>(null)
  const window = useMemo(() => periodWindow(view), [view])
  const agenda = useProviderAgenda(window.from, window.to)
  const createBlock = useCreateAgendaBlock()
  const removeBlock = useDeleteAgendaBlock()
  const appointments = agenda.data?.appointments ?? []
  const blocks = agenda.data?.blocks ?? []
  const manuals = agenda.data?.manual_appointments ?? []
  const summary = agendaSummary(appointments)
  const filtered = filter === 'all' ? appointments : appointments.filter(item => item.booking_status === filter)
  const rows = useMemo(() => {
    const next: Row[] = filtered.map(appointment => ({
      key: `appointment-${appointment.id}`,
      at: appointment.scheduled_at,
      kind: 'appointment',
      appointment,
    }))
    if (filter === 'all') {
      blocks.forEach(interval => next.push({ key: `block-${interval.id}`, at: interval.starts_at, kind: 'block', interval }))
      manuals.forEach(interval => next.push({ key: `manual-${interval.id}`, at: interval.starts_at, kind: 'manual', interval }))
    }
    next.sort((left, right) => left.at.localeCompare(right.at))
    return next
  }, [filtered, blocks, manuals, filter])
  const today = saoPauloDate(new Date())
  const groups = useMemo(() => {
    if (view === 'today') return [{ key: 'today', title: null as string | null, rows }]
    const grouped = new Map<string, Row[]>()
    rows.forEach(row => {
      const day = saoPauloDate(new Date(row.at))
      grouped.set(day, [...(grouped.get(day) ?? []), row])
    })
    return [...grouped.entries()].map(([day, items]) => ({ key: day, title: dayHeading(day, today), rows: items }))
  }, [rows, view, today])
  const periodEmpty = appointments.length === 0 && blocks.length === 0 && manuals.length === 0
  const filterEmpty = filter !== 'all' && filtered.length === 0
  const loading = agenda.isLoading || (agenda.isFetching && !agenda.data)

  const confirmBlock = async (starts_at: string, ends_at: string) => {
    setBlockError(null)
    try {
      await createBlock.mutateAsync({ starts_at, ends_at })
      setSheetOpen(false)
    } catch (error) {
      setBlockError(getErrorMessage(error))
    }
  }

  const blockAction = (
    <View style={{ gap: space[2] }}>
      {blockError ? <MGText variant="bodySmall" color="error" accessibilityRole="alert">{blockError}</MGText> : null}
      <MGButton
        label="Bloquear horário"
        variant="secondary"
        size="lg"
        iconLeft={<MGIcon name="ban" size={20} color={colors.action.link} />}
        onPress={() => { setBlockError(null); setSheetOpen(true) }}
      />
    </View>
  )

  return (
    <MGScreen brandBar>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: space[2], paddingBottom: space[6], gap: space[3] }}
        showsVerticalScrollIndicator={false}
      >
        <MGText variant="heading" accessibilityRole="header">Agenda do profissional</MGText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {VIEWS.map(item => (
            <MGChip
              key={item.id}
              label={item.label}
              size="sm"
              selected={view === item.id}
              onPress={() => setView(item.id)}
            />
          ))}
        </View>

        {view === 'today' && agenda.data ? (
          <View
            style={{ flexDirection: 'row', gap: space[3], padding: space[4], borderRadius: radius.lg, backgroundColor: colors.surface.supportSubtle }}
          >
            <View accessible accessibilityLabel={visitLabel(summary.visits)} style={{ flex: 1, gap: space[0.5] }}>
              <MGText style={kpiStyle}>{summary.visits}</MGText>
              <MGText variant="caption">{summary.visits === 1 ? 'atendimento hoje' : 'atendimentos hoje'}</MGText>
            </View>
            <View accessible accessibilityLabel={pendingLabel(summary.pending)} style={{ flex: 1, gap: space[0.5] }}>
              <MGText style={kpiStyle}>{summary.pending}</MGText>
              <MGText variant="caption">{summary.pending === 1 ? 'solicitação pendente hoje' : 'solicitações pendentes hoje'}</MGText>
            </View>
            <View accessible accessibilityLabel={summary.upcoming ? `Próximo às ${clockInSaoPaulo(summary.upcoming.scheduled_at)}, ${summary.upcoming.service_name ?? 'serviço'}` : 'Não há próximo horário'} style={{ flex: 1, gap: space[0.5] }}>
              <MGText style={kpiStyle}>{summary.upcoming ? clockInSaoPaulo(summary.upcoming.scheduled_at) : '—'}</MGText>
              <MGText variant="caption" numberOfLines={2}>{summary.upcoming ? `próximo · ${summary.upcoming.service_name ?? 'Serviço'}` : 'Não há próximo horário'}</MGText>
            </View>
          </View>
        ) : null}

        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
            <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>{window.label}</MGText>
            <MGButton
              label="Filtrar"
              variant="tertiary"
              size="sm"
              fullWidth={false}
              onPress={() => setFiltersOpen(open => !open)}
              accessibilityState={{ expanded: filtersOpen }}
              aria-expanded={filtersOpen}
              aria-controls={filtersOpen ? 'agenda-filter-panel' : undefined}
              iconLeft={<MGIcon name="sliders-horizontal" size={16} color={colors.action.link} />}
              iconRight={<MGDisclosureChevron expanded={filtersOpen} size={16} color={colors.action.link} />}
            />
          </View>
          <MGDisclosure open={filtersOpen} nativeID="agenda-filter-panel">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingTop: space[2] }}>
              {FILTERS.map(item => (
                <MGChip
                  key={item.id}
                  label={item.label}
                  size="sm"
                  selected={filter === item.id}
                  onPress={() => setFilter(item.id)}
                />
              ))}
            </View>
          </MGDisclosure>
        </View>

        {loading ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Carregando agenda" style={{ paddingVertical: space[10], alignItems: 'center', justifyContent: 'center', gap: space[2] }}>
            <ActivityIndicator size="large" color={colors.action.primary} />
            <MGText variant="bodySmall" color="secondary">Carregando agenda</MGText>
          </View>
        ) : agenda.isError ? (
          <MGErrorState message="Não foi possível carregar a agenda." onRetry={() => { void agenda.refetch() }} />
        ) : periodEmpty ? (
          <MGEmptyState title="Nenhum atendimento" description="Não há atendimentos no período." />
        ) : filterEmpty ? (
          <MGEmptyState title="Nenhum atendimento" description="O filtro não encontrou atendimentos." />
        ) : (
          <View>
            {groups.map(group => (
              <View key={group.key}>
                {group.title ? <MGText variant="label" color="secondary" style={{ marginBottom: space[2], marginTop: space[2] }}>{group.title}</MGText> : null}
                {group.rows.map(row => {
                  if (row.kind === 'appointment') {
                    const item = row.appointment
                    return (
                      <AgendaAppointmentCard
                        key={row.key}
                        variant="groomer"
                        scheduled_at={item.scheduled_at}
                        booking_status={item.booking_status as BookingStatus}
                        customer_name={item.customer_name ?? undefined}
                        customer_location={item.customer_location ?? ''}
                        service_name={item.service_name ?? undefined}
                        pet_name={item.pet_name}
                        pet_photo_url={item.pet_photo_url}
                        hasConflict={(item.schedule_warnings?.length ?? 0) > 0}
                        onPress={() => navigation.navigate('ProviderBookingDetail', { bookingId: item.id })}
                      />
                    )
                  }
                  const start = clockInSaoPaulo(row.interval.starts_at)
                  const end = clockInSaoPaulo(row.interval.ends_at)
                  const title = row.kind === 'block' ? 'Horário bloqueado' : 'Encaixe manual'
                  return (
                    <View
                      key={row.key}
                      accessible={row.kind !== 'block'}
                      accessibilityLabel={`${title} das ${start} às ${end}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: space[3],
                        marginBottom: space[2],
                        paddingHorizontal: space[3],
                        paddingVertical: space[2],
                        minHeight: 56,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderStyle: 'dashed',
                        borderColor: colors.border.control,
                        backgroundColor: colors.state.disabledSurface,
                      }}
                    >
                      <MGText style={{ width: 52, fontSize: 18, lineHeight: 24, fontFamily: fonts.display, color: colors.text.primary, fontVariant: ['tabular-nums'] }}>{start}</MGText>
                      <View style={{ flex: 1, minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                        <MGIcon name={row.kind === 'block' ? 'ban' : 'clock-3'} size={18} color={colors.text.secondary} />
                        <MGText variant="bodySmall" style={{ flex: 1 }}>{title} · até {end}</MGText>
                      </View>
                      {row.kind === 'block' ? (
                        <MGButton
                          label="Desbloquear"
                          variant="tertiary"
                          size="sm"
                          fullWidth={false}
                          loading={removeBlock.isPending && removeBlock.variables === row.interval.id}
                          accessibilityLabel={`Desbloquear ${start}`}
                          onPress={() => { void removeBlock.mutateAsync(row.interval.id) }}
                        />
                      ) : null}
                    </View>
                  )
                })}
              </View>
            ))}
          </View>
        )}

        {loading ? null : blockAction}
      </ScrollView>
      <BlockTimeSheet
        visible={sheetOpen}
        initialDate={initialBlockDate(window.from, window.to)}
        submitting={createBlock.isPending}
        onClose={() => setSheetOpen(false)}
        onConfirm={(starts, ends) => { void confirmBlock(starts, ends) }}
      />
    </MGScreen>
  )
}
