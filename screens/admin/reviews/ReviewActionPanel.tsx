import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGButton, MGChip, MGIcon, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useHideReview, useRestoreReview } from '../../../hooks/useAdminReviews'
import type { AdminReviewHideReason, AdminReviewItem, AdminReviewNoticeStatus } from '../../../services/adminReviews.service'
import { AppAlert } from '../../../utils/alert'
import { getErrorMessage } from '../../../utils/error'
import { HIDE_REASONS, NOTE_MAX, REASON_MAX, restoreReasonError } from './adminReviewsModel'

export type ReviewAction = 'hide' | 'restore'

type Props = {
  review: AdminReviewItem
  action: ReviewAction
  onCancel: () => void
  onDone: (result: { action: ReviewAction, notice?: AdminReviewNoticeStatus }) => void
}

/**
 * Ocultar (066, AC-03): motivo entre os três de D06, observação interna opcional e confirmação.
 * Restaurar (AC-06): motivo obrigatório e confirmação. Nada aqui muda a nota ou o texto (AC-02).
 */
export default function ReviewActionPanel({ review, action, onCancel, onDone }: Props) {
  const { colors, space, radius } = useMGTheme()
  const [hideReason, setHideReason] = useState<AdminReviewHideReason | null>(null)
  const [note, setNote] = useState('')
  const [restoreReason, setRestoreReason] = useState('')
  const [touched, setTouched] = useState(false)
  const hideMutation = useHideReview(review.id)
  const restoreMutation = useRestoreReview(review.id)
  const hide = action === 'hide'
  const mutation = hide ? hideMutation : restoreMutation
  const pending = mutation.isPending
  const reasonMissing = touched && hide && !hideReason
  const restoreError = touched && !hide ? restoreReasonError(restoreReason) : null
  const selectedReason = HIDE_REASONS.find(option => option.value === hideReason)
  const author = review.author?.name ?? 'o autor'
  const professional = review.provider?.name ?? 'o profissional'
  const prefix = `admin-review-${action}`

  const clearError = () => { if (mutation.isError) mutation.reset() }

  const submit = () => {
    setTouched(true)
    if (hide) {
      if (!hideReason) return
      const label = HIDE_REASONS.find(option => option.value === hideReason)?.label ?? ''
      AppAlert.alert('Ocultar avaliação', `Ocultar a avaliação de ${author} para ${professional} por "${label}"? Ela sai do perfil e da nota do profissional, e ${author} recebe um aviso com o motivo.`, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Ocultar',
          style: 'destructive',
          onPress: () => hideMutation.mutate({ reason: hideReason, note: note.trim() || undefined }, {
            onSuccess: result => onDone({ action: 'hide', notice: result.notice_status }),
          }),
        },
      ])
      return
    }
    if (restoreReasonError(restoreReason)) return
    AppAlert.alert('Restaurar avaliação', `Restaurar a avaliação de ${author} para ${professional}? Ela volta ao perfil e à nota do profissional.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Restaurar',
        onPress: () => restoreMutation.mutate(restoreReason.trim(), {
          onSuccess: () => onDone({ action: 'restore' }),
        }),
      },
    ])
  }

  return (
    <View
      testID={`${prefix}-panel`}
      style={[styles.panel, { gap: space[3], padding: space[4], borderRadius: radius.md, borderColor: hide ? colors.feedback.error : colors.border.subtle, backgroundColor: colors.surface.default }]}
    >
      <MGText variant="title" accessibilityRole="header">{hide ? 'Ocultar avaliação' : 'Restaurar avaliação'}</MGText>
      <View style={{ gap: space[1] }}>
        {(hide
          ? [
            'a avaliação inteira, nota e texto, sai do perfil público;',
            'deixa de contar na média e na contagem de avaliações do profissional;',
            `${author} recebe um e-mail com o motivo escolhido.`,
          ]
          : [
            'a avaliação volta ao perfil público;',
            'volta a contar na média e na contagem de avaliações do profissional.',
          ]).map(line => <MGText key={line} variant="bodySmall" color="secondary">{`• ${line}`}</MGText>)}
      </View>

      {mutation.isError ? (
        <AuthNotice tone="error" testID="admin-review-action-error">{getErrorMessage(mutation.error)}</AuthNotice>
      ) : null}

      {hide ? (
        <>
          <View style={{ gap: space[2] }}>
            <MGText variant="label" nativeID={`${prefix}-reason-label-${review.id}`}>Motivo *</MGText>
            <View role="radiogroup" aria-labelledby={`${prefix}-reason-label-${review.id}`} style={[styles.wrap, { columnGap: space[2] }]}>
              {HIDE_REASONS.map(option => (
                <MGChip
                  key={option.value}
                  testID={`admin-review-reason-${option.value}`}
                  variant="choice"
                  accessibilityRole="radio"
                  label={option.label}
                  accessibilityLabel={option.value === 'unrelated' ? 'Conteúdo sem relação com o atendimento' : option.label}
                  selected={hideReason === option.value}
                  invalid={reasonMissing}
                  disabled={pending}
                  onPress={() => { clearError(); setHideReason(option.value) }}
                />
              ))}
            </View>
            {reasonMissing ? (
              <View style={[styles.row, { gap: space[1] }]}>
                <MGIcon name="circle-alert" size={16} color={colors.feedback.error} />
                <MGText variant="bodySmall" color="error" role="alert" style={styles.shrink}>Escolha o motivo.</MGText>
              </View>
            ) : (
              <MGText variant="bodySmall" color="secondary">
                {selectedReason ? selectedReason.hint : 'Ofensa, dado pessoal ou conteúdo sem relação com o atendimento.'}
              </MGText>
            )}
          </View>
          <View style={{ gap: space[1] }}>
            <MGTextField
              testID="admin-review-note"
              label="Observação interna (opcional)"
              placeholder="Ex.: telefone do profissional no texto."
              helperText="Fica só no histórico da equipe; não vai no e-mail ao autor."
              value={note}
              maxLength={NOTE_MAX}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={{ minHeight: 88, paddingTop: space[2] }}
              editable={!pending}
              onChangeText={next => { clearError(); setNote(next) }}
            />
            <MGText variant="caption" color="secondary" style={styles.counter}>{`${note.length}/${NOTE_MAX}`}</MGText>
          </View>
        </>
      ) : (
        <View style={{ gap: space[1] }}>
          <MGTextField
            testID="admin-review-restore-reason"
            label="Motivo"
            required
            placeholder="Ex.: o autor explicou o contexto e a equipe reviu a decisão."
            helperText={restoreError ? undefined : 'Fica no histórico da equipe.'}
            error={restoreError ?? undefined}
            value={restoreReason}
            maxLength={REASON_MAX}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={{ minHeight: 88, paddingTop: space[2] }}
            editable={!pending}
            onChangeText={next => { clearError(); setRestoreReason(next) }}
            onBlur={() => setTouched(true)}
          />
          <MGText variant="caption" color="secondary" style={styles.counter}>{`${restoreReason.length}/${REASON_MAX}`}</MGText>
        </View>
      )}

      <View style={[styles.wrap, { gap: space[3], justifyContent: 'flex-end' }]}>
        <MGButton testID="admin-review-action-cancel" label="Cancelar" variant="tertiary" fullWidth={false} disabled={pending} onPress={onCancel} style={styles.action} />
        <MGButton
          testID="admin-review-action-confirm"
          label={hide ? 'Ocultar' : 'Restaurar'}
          variant={hide ? 'destructive' : 'primary'}
          fullWidth={false}
          loading={pending}
          onPress={submit}
          style={styles.action}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  counter: { alignSelf: 'flex-end' },
  action: { flexGrow: 1, flexBasis: 140 },
})
