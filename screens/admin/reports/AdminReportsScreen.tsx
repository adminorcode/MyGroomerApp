import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGButton, MGCard, MGChip, MGEmptyState, MGErrorState, MGFilterBar, MGFilterBarItem, MGFilterChips, MGIcon, MGScreen, MGSplitView, MGText, MGTextField } from '../../../design-system/components'
import type { MGFilterChipOption } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminReports } from '../../../hooks/useReports'
import type { AdminReportsStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import { ReportDetailPane } from './AdminReportDetailScreen'
import { ADMIN_REPORTS_PAGE_SIZE, AdminReportListItem, ReportCategory, ReportStatus } from '../../../services/reports.service'
import { getErrorMessage } from '../../../utils/error'
import { CATEGORY_BADGE, formatDay, formatMoment, PARTY_ROLE_LABEL, STATUS_LABEL, STATUS_ORDER } from './adminReportsModel'

const EMPTY: Record<ReportStatus, { title: string, description: string }> = {
  open: { title: 'Nenhuma denúncia aberta', description: 'Quando um tutor ou profissional denunciar um atendimento ou uma conta, a denúncia aparece aqui.' },
  archived: { title: 'Nenhuma denúncia arquivada', description: 'As denúncias arquivadas com motivo ficam nesta lista.' },
  concluded: { title: 'Nenhuma denúncia concluída', description: 'As denúncias concluídas com motivo ficam nesta lista.' },
}

const SEARCH_DELAY_MS = 350
const CATEGORY_OPTIONS: MGFilterChipOption<ReportCategory | null>[] = [
  { value: null, label: 'Todas', accessibilityLabel: 'Todas as categorias' },
  ...(Object.keys(CATEGORY_BADGE) as ReportCategory[]).map(value => ({ value, label: CATEGORY_BADGE[value].label })),
]

/** Seção Denúncias (067, AC-04): abertas com maus-tratos no topo e depois por data; arquivadas e concluídas. */
export default function AdminReportsScreen() {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const navigation = useNavigation<StackNavigationProp<AdminReportsStackParamList, 'AdminReports'>>()
  const [status, setStatus] = useState<ReportStatus>('open')
  const [page, setPage] = useState(1)
  // 072: busca por nome (de quem denunciou ou foi denunciado) e categoria, na API.
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ReportCategory | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => { setQuery(text.trim()); setPage(1) }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])
  const filtering = Boolean(query || category)
  const clearFilters = () => { setText(''); setQuery(''); setCategory(null); setPage(1) }
  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = useAdminReports(status, page, { q: query, category })
  const pages = data ? Math.max(1, Math.ceil(data.total / ADMIN_REPORTS_PAGE_SIZE)) : 1
  const switching = text.trim() !== query || (isFetching && isPlaceholderData)
  const desktop = useDesktopLayout()
  const selected = useRoute<RouteProp<AdminReportsStackParamList, 'AdminReports'>>().params?.denuncia
  const select = (reportId: string | undefined) => navigation.setParams({ denuncia: reportId })
  const open = (reportId: string) => (desktop ? select(reportId) : navigation.navigate('AdminReportDetail', { reportId }))

  const header = (
      <View style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Denúncias</MGText>
        <MGText variant="body" color="secondary">
          Denúncias de tutores e profissionais. Maus-tratos ficam no topo; depois, a mais antiga primeiro. Nenhuma suspensão é automática.
        </MGText>
      </View>
  )

  const filters = (
      <View style={{ gap: space[2] }}>
        <MGText variant="label" nativeID="admin-reports-status-label">Situação</MGText>
        <View role="radiogroup" aria-labelledby="admin-reports-status-label" style={[styles.wrap, { columnGap: space[2] }]}>
          {STATUS_ORDER.map(option => (
            <MGChip
              key={option}
              testID={`admin-reports-tab-${option}`}
              variant="filter"
              accessibilityRole="radio"
              label={data ? `${STATUS_LABEL[option].tab} (${data.counts[option]})` : STATUS_LABEL[option].tab}
              selected={status === option}
              onPress={() => { setStatus(option); setPage(1) }}
            />
          ))}
        </View>
        <MGFilterBar
          label="Filtrar denúncias"
          testID="admin-reports-filters"
          trailing={filtering ? <MGButton testID="admin-reports-clear" label="Limpar filtros" variant="tertiary" size="sm" fullWidth={false} onPress={clearFilters} /> : undefined}
        >
          <MGFilterBarItem width="grow">
            <MGTextField
              testID="admin-reports-search"
              label="Buscar por nome"
              placeholder="Quem denunciou ou foi denunciado"
              icon="search"
              value={text}
              onChangeText={setText}
              autoCorrect={false}
              maxLength={120}
              returnKeyType="search"
              onSubmitEditing={() => { setQuery(text.trim()); setPage(1) }}
              compact={desktop}
            />
          </MGFilterBarItem>
          <MGFilterBarItem width="grow">
            <MGFilterChips label="Categoria" options={CATEGORY_OPTIONS} value={category} onChange={value => { setCategory(value); setPage(1) }} testIDPrefix="admin-reports-category" />
          </MGFilterBarItem>
        </MGFilterBar>
        <View style={[styles.row, { gap: space[2], minHeight: 20 }]} accessibilityLiveRegion="polite">
          {switching ? (
            <View testID="admin-reports-switching" style={[styles.row, { gap: space[2] }]}>
              <ActivityIndicator size="small" color={colors.action.primary} />
              <MGText variant="bodySmall" color="secondary">Carregando…</MGText>
            </View>
          ) : data ? (
            <MGText testID="admin-reports-count" variant="bodySmall" color="secondary">
              {data.total === 1 ? `1 denúncia ${STATUS_LABEL[status].badge.toLowerCase()}` : `${data.total} denúncias ${STATUS_LABEL[status].tab.toLowerCase()}`}{filtering ? ' com estes filtros' : ''}
            </MGText>
          ) : null}
        </View>
      </View>
  )

  const results = (
      isPending ? (
        <View testID="admin-reports-loading" style={[styles.center, { paddingVertical: space[8] }]} accessibilityLabel="Carregando denúncias">
          <ActivityIndicator size="large" color={colors.action.primary} />
        </View>
      ) : isError ? (
        <MGCard testID="admin-reports-error">
          <MGErrorState message={getErrorMessage(error)} onRetry={() => void refetch()} />
        </MGCard>
      ) : data && data.items.length === 0 ? (
        filtering ? (
          <MGCard testID="admin-reports-no-results">
            <MGEmptyState title="Nenhuma denúncia com estes filtros" description="Confira o nome, mude a categoria ou a situação." actionLabel="Limpar filtros" onAction={clearFilters} />
          </MGCard>
        ) : (
          <MGCard testID="admin-reports-empty">
            <MGEmptyState title={EMPTY[status].title} description={EMPTY[status].description} />
          </MGCard>
        )
      ) : data ? (
        <View style={{ gap: space[3] }}>
          <View role="list" aria-label="Denúncias" style={{ gap: space[3] }}>
            {data.items.map(report => (
              <View key={report.id} role="listitem">
                <ReportResult report={report} selected={desktop && report.id === selected} onPress={() => open(report.id)} />
              </View>
            ))}
          </View>
          {pages > 1 ? (
            <View style={[styles.row, styles.pager, { gap: space[3] }]}>
              <MGButton label="Anterior" variant="secondary" fullWidth={false} disabled={page <= 1 || isFetching} onPress={() => setPage(page - 1)} />
              <MGText variant="bodySmall" color="secondary">{`Página ${page} de ${pages}`}</MGText>
              <MGButton label="Próxima" variant="secondary" fullWidth={false} disabled={page >= pages || isFetching} onPress={() => setPage(page + 1)} />
            </View>
          ) : null}
        </View>
      ) : null
  )

  // 071: no computador, a lista fica à esquerda e a denúncia abre no painel ao lado.
  if (desktop) {
    return (
      <MGScreen width="wide" contentStyle={{ paddingTop: space[6], paddingBottom: space[5], gap: space[4] }}>
        {header}
        <MGSplitView
          testID="admin-reports-split"
          detailLabel="Denúncia"
          onCloseDetail={() => select(undefined)}
          detailKey={selected}
          list={<View style={{ gap: space[3] }}>{filters}{results}</View>}
          detail={selected ? <ReportDetailPane reportId={selected} onBack={() => select(undefined)} /> : null}
          placeholder={
            <MGEmptyState
              title="Escolha uma denúncia"
              description="O relato, as fotos, as partes e as decisões aparecem aqui, sem sair da lista."
            />
          }
        />
      </MGScreen>
    )
  }

  return (
    <MGScreen scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      {header}
      {filters}
      {results}
    </MGScreen>
  )
}

function targetLine(report: AdminReportListItem) {
  if (report.target_type === 'booking' && report.booking) {
    return `Atendimento: ${report.booking.service_name ?? 'Serviço'} em ${formatDay(report.booking.scheduled_at)}`
  }
  return `Conta: ${report.reported.name} (${PARTY_ROLE_LABEL[report.reported.role]})`
}

function ReportResult({ report, onPress, selected }: { report: AdminReportListItem, onPress: () => void, selected?: boolean }) {
  const { colors, space } = useMGTheme()
  const category = CATEGORY_BADGE[report.category]
  const target = targetLine(report)
  const reported = `Denunciado: ${report.reported.name} (${PARTY_ROLE_LABEL[report.reported.role]})`
  const reporter = `Por ${report.reporter.name} (${PARTY_ROLE_LABEL[report.reporter.role]})`
  const when = `Enviada em ${formatMoment(report.created_at)}`
  const summary = [category.label, target, reported, report.reported.suspended_at ? 'Conta suspensa' : null, reporter, when,
    report.photo_count ? `${report.photo_count} ${report.photo_count === 1 ? 'foto' : 'fotos'}` : null].filter(Boolean).join('. ')

  return (
    <MGCard testID={`admin-reports-result-${report.id}`} accessibilityLabel={summary} onPress={onPress} selected={selected}>
      <View style={[styles.row, { gap: space[3], alignItems: 'flex-start' }]}>
        <View style={[styles.text, { gap: space[1] }]}>
          <View style={[styles.wrap, { gap: space[2] }]}>
            <MGBadge
              label={category.label}
              tone={category.tone}
              icon={report.category === 'mistreatment' ? <MGIcon name="paw-print" size={12} color={colors.feedback.error} /> : undefined}
            />
            {report.reported.suspended_at ? (
              <MGBadge label="Conta suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
            ) : null}
            {report.photo_count ? (
              <MGBadge label={`${report.photo_count} ${report.photo_count === 1 ? 'foto' : 'fotos'}`} tone="neutral" icon={<MGIcon name="image" size={12} color={colors.text.primary} />} />
            ) : null}
          </View>
          <MGText variant="title" numberOfLines={2}>{target}</MGText>
          {report.target_type === 'booking' ? <MGText variant="bodySmall" numberOfLines={2}>{reported}</MGText> : null}
          <MGText variant="bodySmall" color="secondary" numberOfLines={2}>{reporter}</MGText>
          <MGText variant="caption" color="secondary">{when}</MGText>
        </View>
        <MGIcon name="chevron-right" size={20} color={colors.text.secondary} />
      </View>
    </MGCard>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  pager: { justifyContent: 'space-between' },
  center: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
})
