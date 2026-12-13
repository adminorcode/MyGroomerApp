import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGButton, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAccountAction } from '../../../hooks/useAdminUsers'
import type { AdminNoticeStatus, AdminUserDetail } from '../../../services/adminUsers.service'
import { AppAlert } from '../../../utils/alert'
import { getErrorMessage } from '../../../utils/error'
import { REASON_MAX, reasonError, ROLE_LABEL } from './adminUsersModel'

type Props = {
  user: AdminUserDetail
  action: 'suspend' | 'reactivate'
  onCancel: () => void
  onDone: (result: { action: 'suspend' | 'reactivate', notice: AdminNoticeStatus }) => void
}

/**
 * Suspender ou reativar (065, AC-03, AC-05, AC-06): motivo obrigatório e confirmação.
 * O motivo vai no e-mail ao usuário e no rastro do 069.
 */
export default function AccountActionPanel({ user, action, onCancel, onDone }: Props) {
  const { colors, space, radius } = useMGTheme()
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const mutation = useAccountAction(user.id, action)
  const suspend = action === 'suspend'
  const fieldError = touched ? reasonError(reason) : null

  const effects = suspend
    ? [
      'não consegue mais entrar e perde a sessão aberta na próxima ação no app;',
      ...(user.role === 'provider' ? ['some da busca dos tutores;'] : []),
      'recebe um e-mail com este motivo e pode se defender respondendo ao e-mail.',
    ]
    : [
      'volta a entrar no app;',
      ...(user.role === 'provider' ? ['volta a aparecer na busca dos tutores;'] : []),
      'recebe um e-mail avisando da reativação, com este motivo.',
    ]

  const submit = () => {
    setTouched(true)
    if (reasonError(reason)) return
    const title = suspend ? 'Suspender conta' : 'Reativar conta'
    const message = suspend
      ? `Suspender a conta de ${user.name}? Os pedidos abertos ficam como estão.`
      : `Reativar a conta de ${user.name}?`
    AppAlert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: suspend ? 'Suspender' : 'Reativar',
        style: suspend ? 'destructive' : 'default',
        onPress: () => mutation.mutate(reason.trim(), {
          onSuccess: result => onDone({ action, notice: result.notice_status }),
        }),
      },
    ])
  }

  return (
    <View
      testID={`admin-user-${action}-panel`}
      style={[styles.panel, { gap: space[3], padding: space[4], borderRadius: radius.md, borderColor: suspend ? colors.feedback.error : colors.border.subtle, backgroundColor: colors.surface.default }]}
    >
      <MGText variant="title" accessibilityRole="header">{suspend ? 'Suspender conta' : 'Reativar conta'}</MGText>
      <View style={{ gap: space[1] }}>
        <MGText variant="bodySmall" color="secondary">{`${ROLE_LABEL[user.role]} ${user.name}:`}</MGText>
        {effects.map(line => <MGText key={line} variant="bodySmall" color="secondary">{`• ${line}`}</MGText>)}
      </View>
      {mutation.isError ? (
        <AuthNotice tone="error" testID="admin-user-action-error">{getErrorMessage(mutation.error)}</AuthNotice>
      ) : null}
      <View style={{ gap: space[1] }}>
        <MGTextField
          testID="admin-user-reason"
          label="Motivo"
          required
          placeholder={suspend ? 'Ex.: conduta inadequada relatada por tutores em atendimentos.' : 'Ex.: defesa aceita pela equipe.'}
          helperText={fieldError ? undefined : 'Vai no e-mail ao usuário e fica no histórico da conta.'}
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
        <MGButton testID="admin-user-action-cancel" label="Cancelar" variant="tertiary" fullWidth={false} disabled={mutation.isPending} onPress={onCancel} style={styles.action} />
        <MGButton
          testID="admin-user-action-confirm"
          label={suspend ? 'Suspender' : 'Reativar'}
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
