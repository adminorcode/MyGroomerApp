import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGBadge, MGButton, MGCard, MGChip, MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminReviews } from '../../../hooks/useAdminReviews'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import { ADMIN_REVIEWS_PAGE_SIZE, AdminReviewItem, AdminReviewNoticeStatus, AdminReviewStatus } from '../../../services/adminReviews.service'
import { getErrorMessage } from '../../../utils/error'
import { formatDay, NOTICE_LABEL, RATING_FILTERS } from './adminReviewsModel'
import ReviewActionPanel, { ReviewAction } from './ReviewActionPanel'

const SEARCH_DELAY_MS = 350

const STATUS_FILTERS: { value: AdminReviewStatus | null, label: string }[] = [
  { value: null, label: 'Todas' },
  { value: 'visible', label: 'Visíveis' },
  { value: 'hidden', label: 'Ocultas' },
]

type Done = { id: string, action: ReviewAction, notice?: AdminReviewNoticeStatus }

/**
 * Seção Avaliações (066, D06): lista as avaliações recentes com filtro por nota, profissional e
 * situação; oculta (motivo e confirmação) e restaura (motivo). Nenhum controle edita nota ou texto.
 */
export default function AdminReviewsScreen() {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const [text, setText] = useState('')
  const [provider, setProvider] = useState('')
  const [rating, setRating] = useState<number | null>(null)
  const [status, setStatus] = useState<AdminReviewStatus | null>(null)
  const [page, setPage] = useState(1)
  const [panel, setPanel] = useState<{ id: string, action: ReviewAction } | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  // A busca por profissional roda sozinha depois de uma pausa na digitação; a página volta para a primeira.
  useEffect(() => {
    const timer = setTimeout(() => {
      setProvider(text.trim())
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = useAdminReviews({ rating, provider, status, page })
  const searching = text.trim() !== provider || (isFetching && isPlaceholderData)
  const pages = data ? Math.max(1, Math.ceil(data.total / ADMIN_REVIEWS_PAGE_SIZE)) : 1
  const filtered = Boolean(provider || rating || status)

  const pickRating = (value: number | null) => { setRating(value); setPage(1) }
  const pickStatus = (value: AdminReviewStatus | null) => { setStatus(value); setPage(1) }

  return (
    <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      <View style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Avaliações</MGText>
        <MGText variant="body" color="secondary">
          Revise o que os tutores escreveram. Oculte avaliações com ofensa, dado pessoal ou conteúdo sem relação com o atendimento. A nota e o texto nunca são editados.
        </MGText>
      </View>

      <View style={{ gap: space[3] }}>
        {/* 071: no computador, busca, nota e situação ficam numa linha. */}
        <View style={desktop ? [styles.filterRow, { gap: space[5] }] : { gap: space[3] }}>
        <View style={desktop ? { width: 360 } : undefined}>
        <MGTextField
          testID="admin-reviews-provider"
          label="Profissional"
          placeholder="Nome ou e-mail do profissional"
          icon="search"
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={120}
          returnKeyType="search"
          onSubmitEditing={() => { setProvider(text.trim()); setPage(1) }}
          compact={desktop}
        />
        </View>
        <FilterGroup label="Nota" id="admin-reviews-rating-label">
          <MGChip testID="admin-reviews-rating-all" variant="filter" accessibilityRole="radio" label="Todas" accessibilityLabel="Todas as notas" selected={rating === null} onPress={() => pickRating(null)} />
          {RATING_FILTERS.map(value => (
            <MGChip
              key={value}
              testID={`admin-reviews-rating-${value}`}
              variant="filter"
              accessibilityRole="radio"
              label={`${value} ★`}
              accessibilityLabel={`Nota ${value}`}
              selected={rating === value}
              onPress={() => pickRating(value)}
            />
          ))}
        </FilterGroup>
        <FilterGroup label="Situação" id="admin-reviews-status-label">
          {STATUS_FILTERS.map(option => (
            <MGChip
              key={option.label}
              testID={`admin-reviews-status-${option.value ?? 'all'}`}
              variant="filter"
              accessibilityRole="radio"
              label={option.label}
              accessibilityLabel={option.value ? option.label : 'Todas as situações'}
              selected={status === option.value}
              onPress={() => pickStatus(option.value)}
            />
          ))}
        </FilterGroup>
        </View>
        <View style={[styles.row, { gap: space[2], minHeight: 20 }]} accessibilityLiveRegion="polite">
          {searching ? (
            <View testID="admin-reviews-searching" style={[styles.row, { gap: space[2] }]}>
              <ActivityIndicator size="small" color={colors.action.primary} />
              <MGText variant="bodySmall" color="secondary">Buscando…</MGText>
            </View>
          ) : data ? (
            <MGText testID="admin-reviews-count" variant="bodySmall" color="secondary">
              {`${data.total === 1 ? '1 avaliação' : `${data.total} avaliações`}${filtered ? ' com estes filtros' : ', das mais recentes'}`}
            </MGText>
          ) : null}
        </View>
      </View>

      {isPending ? (
        <View testID="admin-reviews-loading" style={[styles.center, { paddingVertical: space[8] }]} accessibilityLabel="Carregando avaliações">
          <ActivityIndicator size="large" color={colors.action.primary} />
        </View>
      ) : isError ? (
        <MGCard testID="admin-reviews-error">
          <MGErrorState message={getErrorMessage(error)} onRetry={() => void refetch()} />
        </MGCard>
      ) : data && data.items.length === 0 ? (
        <MGCard testID="admin-reviews-empty">
          <MGEmptyState
            title="Nenhuma avaliação encontrada"
            description={filtered ? 'Mude a nota, a situação ou o profissional e tente de novo.' : 'Ainda não há avaliações de atendimentos.'}
          />
        </MGCard>
      ) : data ? (
        <View style={{ gap: space[3] }}>
          {/* 071: no computador, duas avaliações por linha (o texto do tutor continua legível). */}
          <View role="list" aria-label="Avaliações encontradas" style={desktop ? [styles.grid, { marginHorizontal: -space[2] }] : { gap: space[3] }}>
            {data.items.map(review => (
              <View key={review.id} role="listitem" style={desktop ? { width: '50%', paddingHorizontal: space[2], paddingBottom: space[4] } : undefined}>
                <ReviewCard
                  review={review}
                  action={panel?.id === review.id ? panel.action : null}
                  done={done?.id === review.id ? done : null}
                  onOpen={action => { setDone(null); setPanel({ id: review.id, action }) }}
                  onClose={() => setPanel(null)}
                  onDone={result => { setPanel(null); setDone({ id: review.id, ...result }) }}
                />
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
      ) : null}
    </MGScreen>
  )
}

function FilterGroup({ label, id, children }: { label: string, id: string, children: React.ReactNode }) {
  const { space } = useMGTheme()
  return (
    <View style={{ gap: space[1] }}>
      <MGText variant="label" nativeID={id}>{label}</MGText>
      <View role="radiogroup" aria-labelledby={id} style={[styles.wrap, { columnGap: space[2] }]}>
        {children}
      </View>
    </View>
  )
}

function Stars({ rating }: { rating: number }) {
  const { colors } = useMGTheme()
  return (
    <View style={[styles.row, { gap: 2 }]} accessible={false}>
      {[1, 2, 3, 4, 5].map(star => (
        <MGIcon
          key={star}
          name="star"
          size={16}
          color={star <= rating ? colors.text.primary : colors.border.control}
          fill={star <= rating ? colors.text.primary : 'none'}
        />
      ))}
    </View>
  )
}

type CardProps = {
  review: AdminReviewItem
  action: ReviewAction | null
  done: Done | null
  onOpen: (action: ReviewAction) => void
  onClose: () => void
  onDone: (result: { action: ReviewAction, notice?: AdminReviewNoticeStatus }) => void
}

function ReviewCard({ review, action, done, onOpen, onClose, onDone }: CardProps) {
  const { colors, space, radius } = useMGTheme()
  const hidden = review.status === 'hidden'
  const author = review.author ? review.author.name : 'Conta removida'
  const professional = review.provider ? review.provider.name : 'Conta removida'

  return (
    <MGCard testID={`admin-review-${review.id}`}>
      <View style={{ gap: space[3] }}>
        <View style={[styles.wrap, { gap: space[2], alignItems: 'center', justifyContent: 'space-between' }]}>
          <View style={[styles.row, { gap: space[2] }]}>
            <Stars rating={review.rating} />
            <MGText testID={`admin-review-${review.id}-rating`} variant="label">{`Nota ${review.rating} de 5`}</MGText>
          </View>
          <View testID={`admin-review-${review.id}-status`}>
            {hidden ? (
              <MGBadge label="Oculta" tone="error" icon={<MGIcon name="eye-off" size={12} color={colors.feedback.error} />} />
            ) : (
              <MGBadge label="Visível no perfil" tone="success" icon={<MGIcon name="eye" size={12} color={colors.feedback.success} />} />
            )}
          </View>
        </View>

        {review.comment ? (
          <MGText testID={`admin-review-${review.id}-comment`} variant="body" style={styles.breakable}>{review.comment}</MGText>
        ) : (
          <MGText variant="body" color="secondary">Sem comentário, só a nota.</MGText>
        )}

        <View style={{ gap: space[1] }}>
          <MGText variant="bodySmall" color="secondary" style={styles.breakable}>
            <MGText variant="bodySmall" style={{ fontWeight: '700' }}>Autor: </MGText>
            {review.author ? `${author} · ${review.author.email}` : author}
          </MGText>
          <MGText variant="bodySmall" color="secondary" style={styles.breakable}>
            <MGText variant="bodySmall" style={{ fontWeight: '700' }}>Profissional: </MGText>
            {professional}
          </MGText>
          <MGText variant="caption" color="secondary">{`Avaliado em ${formatDay(review.created_at)}`}</MGText>
        </View>

        {hidden && review.hidden ? (
          <View
            testID={`admin-review-${review.id}-hidden`}
            style={{ gap: space[1], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.errorSurface }}
          >
            <MGText variant="label">{`Motivo: ${review.hidden.reason_label}`}</MGText>
            <MGText variant="bodySmall" color="secondary">
              {`Oculta em ${formatDay(review.hidden.at)}${review.hidden.by_name ? ` por ${review.hidden.by_name}` : ''}. Não aparece no perfil e não conta na nota do profissional.`}
            </MGText>
            {review.hidden.note ? (
              <MGText variant="bodySmall" color="secondary" style={styles.breakable}>{`Observação interna: ${review.hidden.note}`}</MGText>
            ) : null}
            {review.notice ? (
              <MGText variant="bodySmall" color="secondary">{`Aviso ao autor ${NOTICE_LABEL[review.notice.status]}.`}</MGText>
            ) : null}
          </View>
        ) : null}

        {!hidden && review.restored ? (
          <MGText testID={`admin-review-${review.id}-restored`} variant="bodySmall" color="secondary" style={styles.breakable}>
            {`Restaurada em ${formatDay(review.restored.at)}${review.restored.by_name ? ` por ${review.restored.by_name}` : ''}. Motivo: ${review.restored.reason}`}
          </MGText>
        ) : null}

        {done ? (
          <AuthNotice tone="success" testID={`admin-review-${review.id}-done`}>
            {done.action === 'hide'
              ? 'Avaliação ocultada. Ela saiu do perfil e da nota do profissional.'
              : 'Avaliação restaurada. Ela volta ao perfil e à nota do profissional.'}
          </AuthNotice>
        ) : null}

        {action ? (
          <ReviewActionPanel review={review} action={action} onCancel={onClose} onDone={onDone} />
        ) : (
          <View style={[styles.wrap, { justifyContent: 'flex-end' }]}>
            {hidden ? (
              <MGButton
                testID={`admin-review-${review.id}-restore`}
                label="Restaurar avaliação"
                variant="secondary"
                fullWidth={false}
                iconLeft={<MGIcon name="eye" size={18} color={colors.action.primary} />}
                onPress={() => onOpen('restore')}
                style={styles.action}
              />
            ) : (
              <MGButton
                testID={`admin-review-${review.id}-hide`}
                label="Ocultar avaliação"
                variant="destructive"
                fullWidth={false}
                iconLeft={<MGIcon name="eye-off" size={18} color={colors.feedback.error} />}
                onPress={() => onOpen('hide')}
                style={styles.action}
              />
            )}
          </View>
        )}
      </View>
    </MGCard>
  )
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  pager: { justifyContent: 'space-between' },
  center: { alignItems: 'center', justifyContent: 'center' },
  breakable: { flexShrink: 1, wordBreak: 'break-word' } as object,
  action: { flexGrow: 1, flexBasis: 200, maxWidth: 320 },
})
