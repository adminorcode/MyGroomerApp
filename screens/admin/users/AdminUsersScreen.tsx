import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGButton, MGCard, MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminUsers } from '../../../hooks/useAdminUsers'
import type { AdminUsersStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import { ADMIN_USERS_PAGE_SIZE, AdminUserListItem } from '../../../services/adminUsers.service'
import { getErrorMessage } from '../../../utils/error'
import { formatDay, ROLE_LABEL, VERIFICATION_LABEL } from './adminUsersModel'

const SEARCH_DELAY_MS = 350

/** Seção Usuários (065, AC-01): busca por nome ou e-mail de tutores e profissionais. */
export default function AdminUsersScreen() {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const navigation = useNavigation<StackNavigationProp<AdminUsersStackParamList, 'AdminUsers'>>()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  // A busca roda sozinha depois de uma pausa na digitação; a página volta para a primeira.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim())
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = useAdminUsers(query, page)
  // Pausa da digitação ou nova busca em andamento: o indicador fica junto do campo e a lista anterior segue visível.
  const searching = text.trim() !== query || (isFetching && isPlaceholderData)
  const pages = data ? Math.max(1, Math.ceil(data.total / ADMIN_USERS_PAGE_SIZE)) : 1

  return (
    <MGScreen scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      <View style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Usuários</MGText>
        <MGText variant="body" color="secondary">Encontre tutores e profissionais, veja a situação da conta e suspenda ou reative com motivo.</MGText>
      </View>

      <View style={{ gap: space[2] }}>
        <MGTextField
          testID="admin-users-search"
          label="Buscar por nome ou e-mail"
          placeholder="Ex.: Ana ou ana@email.com"
          icon="search"
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={120}
          returnKeyType="search"
          onSubmitEditing={() => { setQuery(text.trim()); setPage(1) }}
        />
        <View style={[styles.row, { gap: space[2], minHeight: 20 }]} accessibilityLiveRegion="polite">
          {searching ? (
            <View testID="admin-users-searching" style={[styles.row, { gap: space[2] }]}>
              <ActivityIndicator size="small" color={colors.action.primary} />
              <MGText variant="bodySmall" color="secondary">Buscando…</MGText>
            </View>
          ) : data ? (
            <MGText testID="admin-users-count" variant="bodySmall" color="secondary">
              {data.total === 1 ? '1 conta' : `${data.total} contas`}{query ? ` para "${query}"` : ', das mais recentes'}
            </MGText>
          ) : null}
        </View>
      </View>

      {isPending ? (
        <View testID="admin-users-loading" style={[styles.center, { paddingVertical: space[8] }]} accessibilityLabel="Carregando contas">
          <ActivityIndicator size="large" color={colors.action.primary} />
        </View>
      ) : isError ? (
        <MGCard testID="admin-users-error">
          <MGErrorState message={getErrorMessage(error)} onRetry={() => void refetch()} />
        </MGCard>
      ) : data && data.items.length === 0 ? (
        <MGCard testID="admin-users-empty">
          <MGEmptyState
            title="Nenhuma conta encontrada"
            description={query ? 'Confira o nome ou o e-mail e tente de novo. A busca não diferencia maiúsculas.' : 'Ainda não há tutores ou profissionais cadastrados.'}
          />
        </MGCard>
      ) : data ? (
        <View style={{ gap: space[3] }}>
          <View role="list" aria-label="Contas encontradas" style={{ gap: space[3] }}>
            {data.items.map(user => (
              <View key={user.id} role="listitem">
                <UserResult user={user} onPress={() => navigation.navigate('AdminUserDetail', { userId: user.id })} />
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

function UserResult({ user, onPress }: { user: AdminUserListItem, onPress: () => void }) {
  const { colors, space } = useMGTheme()
  const verification = user.provider ? VERIFICATION_LABEL[user.provider.verification_status] : null
  const situation = user.suspended_at ? 'Conta suspensa' : 'Conta ativa'
  const summary = [
    user.name, user.email, ROLE_LABEL[user.role], situation,
    verification?.label, user.provider ? (user.provider.is_verified ? 'Com selo Verificado' : 'Sem selo') : null,
    `Cadastro em ${formatDay(user.created_at)}`,
  ].filter(Boolean).join('. ')

  return (
    <MGCard testID={`admin-users-result-${user.id}`} accessibilityLabel={summary} onPress={onPress}>
      <View style={[styles.row, { gap: space[3], alignItems: 'flex-start' }]}>
        <View style={[styles.text, { gap: space[1] }]}>
          <MGText variant="title" numberOfLines={2}>{user.name}</MGText>
          <MGText variant="bodySmall" color="secondary" numberOfLines={1} style={styles.email}>{user.email}</MGText>
          <View style={[styles.badges, { gap: space[2], marginTop: space[1] }]}>
            <MGBadge label={ROLE_LABEL[user.role]} tone="neutral" icon={<MGIcon name={user.role === 'provider' ? 'scissors' : 'paw-print'} size={12} color={colors.text.primary} />} />
            {user.suspended_at ? (
              <MGBadge label="Suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
            ) : null}
            {verification ? <MGBadge label={verification.label} tone={verification.tone} /> : null}
            {user.provider?.is_verified ? (
              <MGBadge label="Verificado" tone="success" icon={<MGIcon name="badge-check" size={12} color={colors.feedback.success} />} />
            ) : user.provider ? <MGBadge label="Sem selo" tone="neutral" /> : null}
          </View>
          <MGText variant="caption" color="secondary">{`Cadastro em ${formatDay(user.created_at)}`}</MGText>
        </View>
        <MGIcon name="chevron-right" size={20} color={colors.text.secondary} />
      </View>
    </MGCard>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  pager: { justifyContent: 'space-between' },
  center: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  email: { flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap' },
})
