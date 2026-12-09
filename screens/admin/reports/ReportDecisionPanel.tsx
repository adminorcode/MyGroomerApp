import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGButton, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useReportDecision } from '../../../hooks/useReports'
import type { AdminNoticeStatus } from '../../../services/adminUsers.service'
import type { AdminReportDetail, ReportDecision } from '../../../services/reports.service'
import { AppAlert } from '../../../utils/alert'
import { getErrorMessage } from '../../../utils/error'
import { DECISION_COPY, PARTY_ROLE_LABEL, REASON_MAX, reasonError } from './adminReportsModel'

type Props = {
  report: AdminReportDetail
  decision: ReportDecision
  onCancel: () => void
  onDone: (result: { decision: ReportDecision, notice?: AdminNoticeStatus }) => void
}

/** Arquivar, concluir ou suspender a conta denunciada (067, AC-05): motivo obrigatório e confirmação. */
export default function ReportDecisionPanel({ report, decision, onCancel, onDone }: Props) {
  const { colors, space, radius } = useMGTheme()
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const mutation = useReportDecision(report.id, decision)
  const copy = DECISION_COPY[decision]
  const suspend = decision === 'suspend'
  const fieldError = touched ? reasonError(reason) : null

  const submit = () => {
    setTouched(true)
    if (reasonError(reason)) return
    AppAlert.alert(copy.title, copy.question(report.reported.name), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: copy.confirm,
        style: suspend ? 'destructive' : 'default',
        onPress: () => mutation.mutate(reason.trim(), {
          onSuccess: result => onDone({ decision, notice: result.notice_status }),
        }),
      },
    ])
  }

  return (
    <View
      testID={`admin-report-${decision}-panel`}
      style={[styles.panel, { gap: space[3], padding: space[4], borderRadius: radius.md, borderColor: suspend ? colors.feedback.error : colors.border.subtle, backgroundColor: colors.surface.default }]}
    >
      <MGText variant="title" accessibilityRole="header">{copy.title}</MGText>
      {suspend ? (
        <View style={{ gap: space[1] }}>
          <MGText variant="bodySmall" color="secondary">{`${PARTY_ROLE_LABEL[report.reported.role]} ${report.reported.name}:`}</MGText>
          {[
            'não consegue mais entrar e perde a sessão aberta na próxima ação no app;',
            ...(report.reported.role === 'provider' ? ['some da busca dos tutores;'] : []),
            'recebe um e-mail com este motivo e pode se defender respondendo ao e-mail;',
            'os pedidos abertos ficam como estão. A reativação é feita na seção Usuários.',
          ].map(line => <MGText key={line} variant="bodySmall" color="secondary">{`• ${line}`}</MGText>)}
        </View>
      ) : null}
      {mutation.isError ? (
        <AuthNotice tone="error" testID="admin-report-action-error">{getErrorMessage(mutation.error)}</AuthNotice>
      ) : null}
      <View style={{ gap: space[1] }}>
        <MGTextField
          testID="admin-report-reason"
          label="Motivo"
          required
          placeholder={copy.placeholder}
          helperText={fieldError ? undefined : copy.helper}
          error={fieldError ?? undefined}
          value={reason}
          maxLength={REASON_MAX}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          style={{ minHeight: 88, paddingTop: space[2] }}
          editable={!mutation.isPending}
          onChangeText={next => { if (mutation.isError) mutation.reset(); setReason(next) }}
          onBlur={() => setTouched(true)}
        />
        <MGText variant="caption" color="secondary" style={styles.counter}>{`${reason.length}/${REASON_MAX}`}</MGText>
      </View>
      <View style={[styles.actions, { gap: space[3] }]}>
        <MGButton testID="admin-report-action-cancel" label="Cancelar" variant="tertiary" fullWidth={false} disabled={mutation.isPending} onPress={onCancel} style={styles.action} />
        <MGButton
          testID="admin-report-action-confirm"
          label={copy.confirm}
          variant={suspend ? 'destructive' : 'primary'}
          fullWidth={false}
          loading={mutation.isPending}
          onPress={submit}
          style={styles.action}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1 },
  counter: { alignSelf: 'flex-end' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  action: { flexGrow: 1, flexBasis: 140 },
})
