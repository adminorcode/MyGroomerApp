import { ReactNode, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { MGBadge, MGCard, MGEmptyState, MGErrorState, MGIcon, MGIconButton, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { getAdminMetrics, type AdminMetrics as Metrics, type AdminSearchArea } from '../../services/adminMetrics.service'

/**
 * Métricas do beta no Início do admin (ticket 068). Tudo vem calculado da API; aqui só há
 * formatação (data AAAA-MM-DD → DD/MM/AAAA, decimal com vírgula e plural).
 */

const dateLabel = (iso: string) => {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}
const shortDate = (iso: string) => {
  const [, month, day] = iso.split('-')
  return `${day}/${month}`
}
/** "07/12 a 13/12/2026"; o ano do início aparece só quando a semana cruza o ano. */
const weekRange = (start: string, end: string) =>
  `${start.slice(0, 4) === end.slice(0, 4) ? shortDate(start) : dateLabel(start)} a ${dateLabel(end)}`
const decimal = (value: number) => String(value).replace('.', ',')
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const days = (value: number) => `${decimal(value)} ${value === 1 ? 'dia' : 'dias'}`
const percent = (value: number | null) => (value === null ? '—' : `${value}%`)

type CardProps = {
  testID: string
  icon: MGIconName
  label: string
  value: string
  valueLabel?: string
  detail: string
  comparison: string
  note?: string
  width?: number
  children?: ReactNode
}

function MetricCard({ testID, icon, label, value, valueLabel, detail, comparison, note, width, children }: CardProps) {
  const { colors, space } = useMGTheme()
  return (
    <View role="listitem" style={width ? { width } : styles.full}>
      <MGCard testID={testID} style={styles.cardFill}>
        <View style={{ gap: space[2] }}>
          <View style={[styles.row, { gap: space[2] }]}>
            <MGIcon name={icon} size={18} color={colors.action.link} />
            <MGText variant="label" color="secondary" style={styles.shrink}>{label}</MGText>
          </View>
          <MGText testID={`${testID}-value`} variant="numeric" accessibilityLabel={valueLabel}>{value}</MGText>
          <MGText variant="bodySmall" color="secondary">{detail}</MGText>
          <View style={[styles.divider, { backgroundColor: colors.border.subtle }]} />
          <MGText testID={`${testID}-previous`} variant="bodySmall">{comparison}</MGText>
          {note ? <MGText variant="caption" color="secondary">{note}</MGText> : null}
          {children}
        </View>
      </MGCard>
    </View>
  )
}

const areaName = (row: AdminSearchArea) => {
  if (row.area_kind === 'unknown' || !row.area) return 'Local não identificado'
  if (row.area_kind === 'city' || !row.city || row.city === row.area) return `${row.area} (cidade, sem bairro)`
  return `${row.area} · ${row.city}`
}

function isEmptyWeek(data: Metrics) {
  const week = data.current
  return week.requests_created === 0
    && week.time_to_first_request.providers === 0
    && week.time_to_first_request.without_submission === 0
    && week.searches.total === 0
}

function TrackingNotice({ data }: { data: Metrics }) {
  const { colors, space, radius } = useMGTheme()
  const started = data.searches_tracking_started_on
  const searches = data.current.searches
  const text = !started
    ? 'O registro de buscas ainda não começou. Buscas feitas antes dele não existem.'
    : !searches.tracked
      ? `O registro de buscas começou em ${dateLabel(started)}. Buscas desta semana não foram registradas e não existem.`
      : searches.partially_tracked
        ? `O registro de buscas começou em ${dateLabel(started)}, no meio desta semana. Buscas anteriores a essa data não existem.`
        : `Buscas registradas desde ${dateLabel(started)}. Buscas anteriores a essa data não existem.`
  return (
    <View
      testID="admin-metrics-tracking-notice"
      style={[styles.row, styles.top, { gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.infoSurface }]}
    >
      <MGIcon name="info" size={18} color={colors.feedback.info} />
      <MGText variant="bodySmall" style={[styles.shrink, { color: colors.feedback.info }]}>{text}</MGText>
    </View>
  )
}

export default function AdminMetrics() {
  const { colors, space } = useMGTheme()
  // Sem semana escolhida, a API devolve a atual (America/Sao_Paulo); as setas usam as datas que ela devolve.
  const [week, setWeek] = useState<string | undefined>(undefined)
  const [gridWidth, setGridWidth] = useState(0)
  const metrics = useQuery({
    queryKey: ['admin-metrics', week ?? 'current'],
    queryFn: () => getAdminMetrics(week),
    placeholderData: keepPreviousData,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const data = metrics.data
  const switching = metrics.isFetching && metrics.isPlaceholderData
  // Quatro ou dois indicadores por linha quando cabem; "Buscas sem resultado" ocupa a linha toda com a lista por bairro.
  // 071: no computador largo, os quatro indicadores ficam numa linha só.
  const columns = gridWidth >= 1000 ? 4 : gridWidth >= 520 ? 2 : 1
  const cardWidth = gridWidth && columns > 1 ? (gridWidth - space[3] * (columns - 1)) / columns : undefined

  const header = (
    <View style={[styles.row, styles.between, { gap: space[3] }]}>
      <MGText variant="subheading" accessibilityRole="header" style={styles.shrink}>Métricas do beta</MGText>
    </View>
  )

  if (metrics.isPending) {
    return (
      <View testID="admin-metrics" style={{ gap: space[3] }}>
        {header}
        <MGCard testID="admin-metrics-loading">
          <View role="status" aria-live="polite" style={[styles.row, { gap: space[2] }]}>
            <ActivityIndicator color={colors.action.primary} />
            <MGText variant="body" color="secondary">Carregando as métricas da semana…</MGText>
          </View>
        </MGCard>
      </View>
    )
  }

  if (metrics.isError || !data) {
    return (
      <View testID="admin-metrics" style={{ gap: space[3] }}>
        {header}
        <MGCard testID="admin-metrics-error">
          <MGErrorState message="Não foi possível carregar as métricas. Tente novamente." onRetry={() => void metrics.refetch()} />
        </MGCard>
      </View>
    )
  }

  const current = data.current
  const previous = data.previous
  const weekText = weekRange(data.week.start, data.week.end)
  const previousRange = `${shortDate(data.previous_week.start)} a ${shortDate(data.previous_week.end)}`
  const empty = isEmptyWeek(data)
  const firstRequest = current.time_to_first_request
  const previousFirst = previous.time_to_first_request

  return (
    <View testID="admin-metrics" role="region" aria-label="Métricas do beta" style={{ gap: space[3] }}>
      {header}

      <View style={[styles.row, { gap: space[2] }]}>
        <MGIconButton
          testID="admin-metrics-previous-week"
          variant="outline"
          accessibilityLabel={`Semana anterior, ${previousRange}`}
          disabled={switching}
          onPress={() => setWeek(data.previous_week.start)}
          icon={<MGIcon name="chevron-left" size={20} color={colors.text.primary} />}
        />
        <View style={[styles.shrink, styles.center, { gap: space[0.5] }]} aria-live="polite">
          <MGText testID="admin-metrics-week" variant="title" style={styles.centerText}>{weekText}</MGText>
          {switching ? (
            <View style={[styles.row, { gap: space[1] }]}>
              <ActivityIndicator size="small" color={colors.action.primary} />
              <MGText testID="admin-metrics-switching" variant="caption" color="secondary">Atualizando…</MGText>
            </View>
          ) : data.week.is_current ? (
            <View style={styles.badge}><MGBadge label="Semana atual" tone="info" /></View>
          ) : (
            <MGText variant="caption" color="secondary">Segunda a domingo</MGText>
          )}
        </View>
        <MGIconButton
          testID="admin-metrics-next-week"
          variant="outline"
          accessibilityLabel={data.next_week_start ? 'Próxima semana' : 'Próxima semana, indisponível: esta é a semana atual'}
          disabled={switching || !data.next_week_start}
          onPress={() => data.next_week_start && setWeek(data.next_week_start)}
          icon={<MGIcon name="chevron-right" size={20} color={colors.text.primary} />}
        />
      </View>

      {empty ? (
        <MGCard testID="admin-metrics-empty">
          <MGEmptyState
            title="Sem dados nesta semana"
            description={`Nenhum pedido ou busca registrada de ${weekText}. Profissionais ativos agora: ${data.active_providers.count}.`}
          />
        </MGCard>
      ) : (
        <View
          role="list"
          aria-label="Indicadores da semana"
          onLayout={event => setGridWidth(event.nativeEvent.layout.width)}
          style={[styles.grid, { gap: space[3], opacity: switching ? 0.6 : 1 }]}
        >
          <MetricCard
            testID="admin-metric-requests"
            icon="send"
            label="Pedidos na semana"
            value={String(current.requests_created)}
            detail="Solicitações criadas por tutores"
            comparison={`Semana anterior: ${previous.requests_created}`}
            width={cardWidth}
          />
          <MetricCard
            testID="admin-metric-acceptance"
            icon="check"
            label="Taxa de aceite"
            value={percent(current.acceptance.rate_percent)}
            valueLabel={current.acceptance.rate_percent === null ? 'Sem pedidos respondidos' : undefined}
            detail={current.acceptance.answered === 0
              ? 'Nenhum pedido da semana foi respondido ainda'
              : `${current.acceptance.accepted} aceitos de ${plural(current.acceptance.answered, 'respondido', 'respondidos')}`}
            comparison={`Semana anterior: ${previous.acceptance.rate_percent === null ? 'sem respostas' : `${previous.acceptance.rate_percent}% (${previous.acceptance.accepted} de ${previous.acceptance.answered})`}`}
            width={cardWidth}
          />
          <MetricCard
            testID="admin-metric-active"
            icon="user"
            label="Profissionais ativos"
            value={String(data.active_providers.count)}
            detail="Com serviço ativo e algum dia aberto na rotina"
            comparison="Valor de agora: o cadastro não guarda histórico por semana"
            width={cardWidth}
          />
          <MetricCard
            testID="admin-metric-first-request"
            icon="clock"
            label="Tempo até o primeiro pedido"
            value={firstRequest.median_days === null ? '—' : days(firstRequest.median_days)}
            valueLabel={firstRequest.median_days === null ? 'Sem primeiro pedido nesta semana' : undefined}
            detail={firstRequest.providers === 0
              ? 'Ninguém recebeu o primeiro pedido nesta semana'
              : `Mediana entre ${plural(firstRequest.providers, 'profissional', 'profissionais')} que receberam o primeiro pedido`}
            comparison={`Semana anterior: ${previousFirst.median_days === null ? 'sem primeiro pedido' : `${days(previousFirst.median_days)} (${plural(previousFirst.providers, 'profissional', 'profissionais')})`}`}
            note={firstRequest.without_submission > 0
              ? `${plural(firstRequest.without_submission, 'profissional recebeu', 'profissionais receberam')} o primeiro pedido sem envio do cadastro e não entra${firstRequest.without_submission === 1 ? '' : 'm'} na mediana.`
              : undefined}
            width={cardWidth}
          />
          <MetricCard
            testID="admin-metric-searches"
            icon="search"
            label="Buscas sem resultado"
            value={current.searches.tracked ? String(current.searches.without_result) : '—'}
            valueLabel={current.searches.tracked ? undefined : 'Sem registro de buscas nesta semana'}
            detail={current.searches.tracked
              ? `De ${plural(current.searches.total, 'busca', 'buscas')} de tutores na semana`
              : 'Sem registro de buscas nesta semana'}
            comparison={`Semana anterior: ${previous.searches.tracked ? `${previous.searches.without_result} de ${previous.searches.total}` : 'sem registro'}`}
          >
            {current.searches.tracked ? (
              <View testID="admin-metrics-areas" style={{ gap: space[2], paddingTop: space[2] }}>
                <MGText variant="title" accessibilityRole="header">Por bairro</MGText>
                {data.without_result_by_area.length === 0 ? (
                  <MGText testID="admin-metrics-areas-empty" variant="bodySmall" color="secondary">Todas as buscas da semana encontraram profissional.</MGText>
                ) : (
                  <View role="list" aria-label="Buscas sem resultado por bairro">
                    {data.without_result_by_area.map((row, index) => (
                      <View
                        key={`${row.area_kind}-${row.area}-${row.city}`}
                        role="listitem"
                        aria-label={`${areaName(row)}: ${plural(row.searches, 'busca', 'buscas')}`}
                        style={[styles.row, styles.between, { gap: space[3], paddingVertical: space[2] }, index > 0 ? { borderTopWidth: 1, borderTopColor: colors.border.subtle } : null]}
                      >
                        <MGText variant="body" style={styles.shrink}>{areaName(row)}</MGText>
                        <MGText variant="label">{plural(row.searches, 'busca', 'buscas')}</MGText>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </MetricCard>
        </View>
      )}

      <TrackingNotice data={data} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  between: { justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center' },
  centerText: { textAlign: 'center' },
  shrink: { flex: 1, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  full: { width: '100%' },
  cardFill: { flexGrow: 1 },
  divider: { height: 1, alignSelf: 'stretch' },
  badge: { alignItems: 'center' },
})
