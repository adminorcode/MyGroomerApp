import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGButton, MGCard, MGChip, MGDataTable, MGEmptyState, MGErrorState, MGFilterBar, MGFilterBarItem, MGIcon, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import type { MGDataTableColumn } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminUsers } from '../../../hooks/useAdminUsers'
import type { AdminUsersStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import { ADMIN_USERS_PAGE_SIZE, AdminUserListItem, AdminUserRole, AdminUserSituation } from '../../../services/adminUsers.service'
import { getErrorMessage } from '../../../utils/error'
import { formatDay, ROLE_LABEL, VERIFICATION_LABEL } from './adminUsersModel'

const SEARCH_DELAY_MS = 350

/** Seção Usuários (065, AC-01): busca por nome ou e-mail de tutores e profissionais. */
export default function AdminUsersScreen() {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const navigation = useNavigation<StackNavigationProp<AdminUsersStackParamList, 'AdminUsers'>>()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  // 071: filtros de papel e situação (a API do 065 já aceitava `role` e `status`).
  const [role, setRole] = useState<AdminUserRole | null>(null)
  const [situation, setSituation] = useState<AdminUserSituation | null>(null)

  // A busca roda sozinha depois de uma pausa na digitação; a página volta para a primeira.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim())
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = useAdminUsers(query, page, { role, status: situation })
  // Pausa da digitação ou nova busca em andamento: o indicador fica junto do campo e a lista anterior segue visível.
  const searching = text.trim() !== query || (isFetching && isPlaceholderData)
  const pages = data ? Math.max(1, Math.ceil(data.total / ADMIN_USERS_PAGE_SIZE)) : 1

  return (
    <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      <View style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Usuários</MGText>
        <MGText variant="body" color="secondary">Encontre tutores e profissionais, veja a situação da conta e suspenda ou reative com motivo.</MGText>
      </View>

      <View style={{ gap: space[2] }}>
        <MGFilterBar label="Buscar contas">
          <MGFilterBarItem width={desktop ? 480 : 'grow'}>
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
              compact={desktop}
            />
          </MGFilterBarItem>
          <MGFilterBarItem width={desktop ? 'auto' : 'grow'}>
            <ChipGroup label="Papel" id="admin-users-role-label">
              {ROLE_FILTERS.map(option => (
                <MGChip
                  key={option.label}
                  testID={`admin-users-role-${option.value ?? 'all'}`}
                  variant="filter"
                  accessibilityRole="radio"
                  label={option.label}
                  accessibilityLabel={option.value ? option.label : 'Todos os papéis'}
                  selected={role === option.value}
                  onPress={() => { setRole(option.value); setPage(1) }}
                />
              ))}
            </ChipGroup>
          </MGFilterBarItem>
          <MGFilterBarItem width={desktop ? 'auto' : 'grow'}>
            <ChipGroup label="Situação" id="admin-users-status-label">
              {SITUATION_FILTERS.map(option => (
                <MGChip
                  key={option.label}
                  testID={`admin-users-status-${option.value ?? 'all'}`}
                  variant="filter"
                  accessibilityRole="radio"
                  label={option.label}
                  accessibilityLabel={option.value ? option.label : 'Todas as situações'}
                  selected={situation === option.value}
                  onPress={() => { setSituation(option.value); setPage(1) }}
                />
              ))}
            </ChipGroup>
          </MGFilterBarItem>
        </MGFilterBar>
        <View style={[styles.row, { gap: space[2], minHeight: 20 }]} accessibilityLiveRegion="polite">
          {searching ? (
            <View testID="admin-users-searching" style={[styles.row, { gap: space[2] }]}>
              <ActivityIndicator size="small" color={colors.action.primary} />
              <MGText variant="bodySmall" color="secondary">Buscando…</MGText>
            </View>
          ) : data ? (
            <MGText testID="admin-users-count" variant="bodySmall" color="secondary">
              {data.total === 1 ? '1 conta' : `${data.total} contas`}{query ? ` para "${query}"` : role || situation ? ' com estes filtros' : ', das mais recentes'}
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
            description={query ? 'Confira o nome ou o e-mail e tente de novo. A busca não diferencia maiúsculas.' : role || situation ? 'Mude o papel ou a situação e tente de novo.' : 'Ainda não há tutores ou profissionais cadastrados.'}
          />
        </MGCard>
      ) : data ? (
        <View style={{ gap: space[3] }}>
          {desktop ? (
            <MGDataTable
              testID="admin-users-table"
              label="Contas encontradas"
              columns={userColumns}
              rows={data.items}
              rowKey={user => user.id}
              rowTestID={user => `admin-users-result-${user.id}`}
              rowLabel={userSummary}
              onRowPress={user => navigation.navigate('AdminUserDetail', { userId: user.id })}
              dimmed={searching}
            />
          ) : (
          <View role="list" aria-label="Contas encontradas" style={{ gap: space[3] }}>
            {data.items.map(user => (
              <View key={user.id} role="listitem">
                <UserResult user={user} onPress={() => navigation.navigate('AdminUserDetail', { userId: user.id })} />
              </View>
            ))}
          </View>
          )}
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

/** Resumo lido pelo leitor de tela (cartão no celular, linha da tabela no computador). */
const userSummary = (user: AdminUserListItem) => {
  const verification = user.provider ? VERIFICATION_LABEL[user.provider.verification_status] : null
  return [
    user.name, user.email, ROLE_LABEL[user.role], user.suspended_at ? 'Conta suspensa' : 'Conta ativa',
    verification?.label, user.provider ? (user.provider.is_verified ? 'Com selo Verificado' : 'Sem selo') : null,
    `Cadastro em ${formatDay(user.created_at)}`,
  ].filter(Boolean).join('. ')
}

function RoleBadge({ user }: { user: AdminUserListItem }) {
  const { colors } = useMGTheme()
  return <MGBadge label={ROLE_LABEL[user.role]} tone="neutral" icon={<MGIcon name={user.role === 'provider' ? 'scissors' : 'paw-print'} size={12} color={colors.text.primary} />} />
}

function SituationBadge({ user }: { user: AdminUserListItem }) {
  const { colors } = useMGTheme()
  return user.suspended_at
    ? <MGBadge label="Suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
    : <MGBadge label="Ativa" tone="success" />
}

function SealBadge({ user }: { user: AdminUserListItem }) {
  const { colors } = useMGTheme()
  if (!user.provider) return <MGText variant="bodySmall" color="secondary">—</MGText>
  return user.provider.is_verified
    ? <MGBadge label="Verificado" tone="success" icon={<MGIcon name="badge-check" size={12} color={colors.feedback.success} />} />
    : <MGBadge label="Sem selo" tone="neutral" />
}

const verificationCell = (user: AdminUserListItem) => {
  const verification = user.provider ? VERIFICATION_LABEL[user.provider.verification_status] : null
  return verification ? <MGBadge label={verification.label} tone={verification.tone} /> : <MGText variant="bodySmall" color="secondary">—</MGText>
}

/** Abaixo desta largura de tabela, nome e e-mail dividem uma célula, e validação e selo também. */
const USER_TABLE_COMPACT = 1060

const userColumns = (tableWidth: number) => (tableWidth >= USER_TABLE_COMPACT ? USER_COLUMNS : USER_COLUMNS_COMPACT)

const USER_COLUMNS_COMPACT: MGDataTableColumn<AdminUserListItem>[] = [
  {
    key: 'name', header: 'Nome e e-mail', flex: 1,
    render: user => (
      <View style={{ gap: 2, maxWidth: '100%' }}>
        <MGText variant="label" numberOfLines={1}>{user.name}</MGText>
        <MGText variant="caption" color="secondary" numberOfLines={1}>{user.email}</MGText>
      </View>
    ),
  },
  { key: 'role', header: 'Papel', width: 124, render: user => <RoleBadge user={user} /> },
  { key: 'situation', header: 'Conta', width: 96, render: user => <SituationBadge user={user} /> },
  {
    key: 'verification', header: 'Validação e selo', width: 184,
    render: user => (user.provider
      ? <View style={{ gap: 4, alignItems: 'flex-start' }}>{verificationCell(user)}<SealBadge user={user} /></View>
      : <MGText variant="bodySmall" color="secondary">—</MGText>),
  },
  { key: 'created', header: 'Cadastro', width: 100, render: user => <MGText variant="bodySmall">{formatDay(user.created_at)}</MGText> },
]

/** 071: colunas da tabela de contas no computador. */
const USER_COLUMNS: MGDataTableColumn<AdminUserListItem>[] = [
  { key: 'name', header: 'Nome', flex: 1.3, render: user => <MGText variant="label" numberOfLines={1}>{user.name}</MGText> },
  { key: 'email', header: 'E-mail', flex: 1.7, render: user => <MGText variant="bodySmall" color="secondary" numberOfLines={1}>{user.email}</MGText> },
  { key: 'role', header: 'Papel', width: 140, render: user => <RoleBadge user={user} /> },
  { key: 'situation', header: 'Conta', width: 120, render: user => <SituationBadge user={user} /> },
  {
    key: 'verification', header: 'Validação', width: 184,
    render: verificationCell,
  },
  { key: 'seal', header: 'Selo', width: 128, render: user => <SealBadge user={user} /> },
  { key: 'created', header: 'Cadastro', width: 112, render: user => <MGText variant="bodySmall">{formatDay(user.created_at)}</MGText> },
]

function UserResult({ user, onPress }: { user: AdminUserListItem, onPress: () => void }) {
  const { colors, space } = useMGTheme()
  const verification = user.provider ? VERIFICATION_LABEL[user.provider.verification_status] : null
  const summary = userSummary(user)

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

const ROLE_FILTERS: { value: AdminUserRole | null, label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'customer', label: 'Tutores' },
  { value: 'provider', label: 'Profissionais' },
]

const SITUATION_FILTERS: { value: AdminUserSituation | null, label: string }[] = [
  { value: null, label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'suspended', label: 'Suspensas' },
]

function ChipGroup({ label, id, children }: { label: string, id: string, children: React.ReactNode }) {
  const { space } = useMGTheme()
  return (
    <View style={{ gap: space[1] }}>
      <MGText variant="label" nativeID={id}>{label}</MGText>
      <View role="radiogroup" aria-labelledby={id} style={[styles.badges, { columnGap: space[2] }]}>
        {children}
      </View>
    </View>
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
