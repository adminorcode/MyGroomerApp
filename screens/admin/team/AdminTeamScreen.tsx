import { useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGBadge, MGButton, MGCard, MGEmptyState, MGErrorState, MGFilterBar, MGFilterBarItem, MGFilterChips, MGIcon, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import type { MGFilterChipOption } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminTeam, useCancelInvite, useCreateInvite, useResendInvite } from '../../../hooks/useAdminInvites'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import type { AdminTeamMember, PendingAdminInvite } from '../../../services/adminInvites.service'
import { AppAlert } from '../../../utils/alert'
import { getErrorMessage } from '../../../utils/error'
import { formatDay } from '../users/adminUsersModel'
import {
  apiFieldError,
  INVITE_EMAIL_MAX,
  INVITE_NAME_MAX,
  inviteEmailError,
  inviteNameError,
  maskInviteEmail,
  noticeText,
} from './teamModel'

type Notice = { tone: 'success' | 'error', text: string }
type Show = 'admins' | 'invites' | null

const SHOW_OPTIONS: MGFilterChipOption<Show>[] = [
  { value: null, label: 'Todos', accessibilityLabel: 'Admins e convites' },
  { value: 'admins', label: 'Admins ativos' },
  { value: 'invites', label: 'Convites pendentes' },
]
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const matches = (term: string, ...fields: (string | null)[]) => !term || fields.some(field => field && normalize(field).includes(term))

/**
 * Seção Equipe (070): admins ativos, convites pendentes, convidar, reenviar e cancelar.
 * Sem ação de desativar ou rebaixar admin (D15): isso fica com o suporte técnico.
 */
export default function AdminTeamScreen() {
  const { colors, space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const sideWidth = useWindowDimensions().width >= 1280 ? 400 : 320
  const team = useAdminTeam()
  const resend = useResendInvite()
  const cancel = useCancelInvite()
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  // 072: busca por nome ou e-mail e filtro entre admins e convites.
  const [search, setSearch] = useState('')
  const [show, setShow] = useState<Show>(null)
  const term = normalize(search)
  const invites = useMemo(() => (team.data?.invites ?? []).filter(invite => matches(term, invite.name, invite.email)), [team.data, term])
  const admins = useMemo(() => (team.data?.admins ?? []).filter(admin => matches(term, admin.name, admin.email)), [team.data, term])
  const filtering = Boolean(term || show)
  const clearFilters = () => { setSearch(''); setShow(null) }

  const onResend = (invite: PendingAdminInvite) => {
    setNotice(null)
    setBusyId(invite.id)
    resend.mutate(invite.id, {
      onSuccess: result => setNotice({ tone: result.notice_status === 'failed' ? 'error' : 'success', text: noticeText(result.notice_status, invite.email, 'resent') }),
      onError: error => setNotice({ tone: 'error', text: getErrorMessage(error) }),
      onSettled: () => setBusyId(null),
    })
  }

  const onCancel = (invite: PendingAdminInvite) => {
    AppAlert.alert('Cancelar convite', `Cancelar o convite de ${invite.email}? O link enviado deixa de valer.`, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar convite',
        style: 'destructive',
        onPress: () => {
          setNotice(null)
          setBusyId(invite.id)
          cancel.mutate(invite.id, {
            onSuccess: () => setNotice({ tone: 'success', text: `Convite de ${invite.email} cancelado. O link não vale mais.` }),
            onError: error => setNotice({ tone: 'error', text: getErrorMessage(error) }),
            onSettled: () => setBusyId(null),
          })
        },
      },
    ])
  }

  return (
    <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
      <View testID="admin-team" style={{ gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">Equipe</MGText>
        <MGText variant="body" color="secondary">Quem tem acesso à área de admin. Convide alguém por e-mail para formar a equipe.</MGText>
      </View>

      {desktop ? null : <InviteForm onSent={setNotice} />}

      {notice ? (
        <AuthNotice tone={notice.tone} testID="admin-team-notice">{notice.text}</AuthNotice>
      ) : null}

      {/* 071: no computador, listas à esquerda e o formulário de convite fixo numa coluna à direita. */}
      <View style={desktop ? [styles.columns, { gap: space[6] }] : undefined}>
      <View style={desktop ? [styles.main, { gap: space[5] }] : { gap: space[5] }}>
      {team.isPending ? (
        <View testID="admin-team-loading" style={[styles.center, { paddingVertical: space[8], gap: space[2] }]} accessibilityLabel="Carregando a equipe">
          <ActivityIndicator size="large" color={colors.action.primary} />
          <MGText variant="bodySmall" color="secondary">Carregando a equipe…</MGText>
        </View>
      ) : team.isError ? (
        <MGCard testID="admin-team-error">
          <MGErrorState message={getErrorMessage(team.error)} onRetry={() => void team.refetch()} />
        </MGCard>
      ) : team.data ? (
        <>
          <MGFilterBar
            label="Filtrar equipe"
            testID="admin-team-filters"
            trailing={filtering ? <MGButton testID="admin-team-clear" label="Limpar filtros" variant="tertiary" size="sm" fullWidth={false} onPress={clearFilters} /> : undefined}
          >
            <MGFilterBarItem width={desktop ? 320 : 'grow'}>
              <MGTextField
                testID="admin-team-search"
                label="Buscar por nome ou e-mail"
                placeholder="Ex.: Ana ou ana@email.com"
                icon="search"
                value={search}
                onChangeText={setSearch}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={120}
                returnKeyType="search"
                compact={desktop}
              />
            </MGFilterBarItem>
            <MGFilterBarItem width={desktop ? 'auto' : 'grow'}>
              <MGFilterChips label="Mostrar" options={SHOW_OPTIONS} value={show} onChange={setShow} testIDPrefix="admin-team-show" />
            </MGFilterBarItem>
          </MGFilterBar>

          {show === 'admins' ? null : (
          <View style={{ gap: space[3] }}>
            <SectionTitle title="Convites pendentes" count={invites.length} />
            {invites.length === 0 ? (
              <MGCard testID="admin-team-invites-empty">
                {term && team.data.invites.length > 0
                  ? <MGEmptyState title="Nenhum convite com esta busca" description="Confira o nome ou o e-mail." />
                  : <MGEmptyState title="Nenhum convite pendente" description="Os convites enviados aparecem aqui até a pessoa aceitar ou o convite ser cancelado." />}
              </MGCard>
            ) : (
              <View role="list" aria-label="Convites pendentes" style={{ gap: space[3] }}>
                {invites.map(invite => (
                  <View key={invite.id} role="listitem">
                    <InviteItem
                      inline={desktop}
                      invite={invite}
                      busy={busyId === invite.id}
                      disabled={busyId !== null}
                      resending={busyId === invite.id && resend.isPending}
                      cancelling={busyId === invite.id && cancel.isPending}
                      onResend={() => onResend(invite)}
                      onCancel={() => onCancel(invite)}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>

          )}

          {show === 'invites' ? null : (
          <View style={{ gap: space[3] }}>
            <SectionTitle title="Admins ativos" count={admins.length} />
            {admins.length === 0 ? (
              <MGCard testID="admin-team-admins-empty">
                {term && team.data.admins.length > 0
                  ? <MGEmptyState title="Nenhum admin com esta busca" description="Confira o nome ou o e-mail." />
                  : <MGEmptyState title="Nenhum admin ativo" description="O primeiro admin entra pelo convite enviado ao e-mail configurado na API." />}
              </MGCard>
            ) : (
              <View role="list" aria-label="Admins ativos" style={{ gap: space[3] }}>
                {admins.map(admin => (
                  <View key={admin.id} role="listitem">
                    <AdminItem admin={admin} />
                  </View>
                ))}
              </View>
            )}
            <View style={[styles.row, { gap: space[2], alignItems: 'flex-start' }]}>
              <MGIcon name="info" size={16} color={colors.text.secondary} />
              <MGText variant="bodySmall" color="secondary" style={styles.text}>
                Para desativar ou rebaixar alguém da equipe, fale com o suporte técnico.
              </MGText>
            </View>
          </View>
          )}
        </>
      ) : null}
      </View>
      {desktop ? <View style={[styles.side, { width: sideWidth }]}><InviteForm onSent={setNotice} /></View> : null}
      </View>
    </MGScreen>
  )
}

function SectionTitle({ title, count }: { title: string, count: number }) {
  const { space } = useMGTheme()
  return (
    <View style={[styles.row, { gap: space[2] }]}>
      <MGText variant="subheading" accessibilityRole="header">{title}</MGText>
      <MGBadge label={String(count)} tone="neutral" />
    </View>
  )
}

/** Convidar por nome e e-mail (AC-01, AC-02, AC-mascara). */
function InviteForm({ onSent }: { onSent: (notice: Notice) => void }) {
  const { space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const create = useCreateInvite()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [touched, setTouched] = useState({ name: false, email: false })
  const [serverErrors, setServerErrors] = useState<{ name?: string, email?: string }>({})

  const nameError = serverErrors.name ?? (touched.name ? inviteNameError(name) : null)
  const emailError = serverErrors.email ?? (touched.email ? inviteEmailError(email) : null)
  const generalError = create.isError && !apiFieldError(create.error, 'email') && !apiFieldError(create.error, 'name')
    ? getErrorMessage(create.error)
    : null

  const submit = () => {
    setTouched({ name: true, email: true })
    if (inviteNameError(name) || inviteEmailError(email)) return
    const input = { name: name.trim(), email: maskInviteEmail(email) }
    create.mutate(input, {
      onSuccess: result => {
        onSent({ tone: result.notice_status === 'failed' ? 'error' : 'success', text: noticeText(result.notice_status, result.invite.email, 'sent') })
        setName('')
        setEmail('')
        setTouched({ name: false, email: false })
      },
      onError: error => setServerErrors({
        name: apiFieldError(error, 'name') ?? undefined,
        email: apiFieldError(error, 'email') ?? undefined,
      }),
    })
  }

  return (
    <MGCard testID="admin-invite-form">
      <View style={{ gap: space[4] }}>
        <View style={{ gap: space[1] }}>
          <MGText variant="title" accessibilityRole="header">Convidar para a equipe</MGText>
          <MGText variant="bodySmall" color="secondary">
            A pessoa recebe um link por e-mail, válido por 7 dias, para criar a senha e entrar. O convite cria uma conta nova: e-mail que já tem conta no app não pode ser convidado.
          </MGText>
        </View>
        {generalError ? <AuthNotice tone="error" testID="admin-invite-error">{generalError}</AuthNotice> : null}
        <View style={[styles.fields, { gap: space[4] }]}>
          <View style={styles.field}>
            <MGTextField
              testID="admin-invite-name"
              label="Nome"
              required
              placeholder="Ex.: Ana Souza"
              value={name}
              maxLength={INVITE_NAME_MAX}
              autoCapitalize="words"
              autoComplete="name"
              editable={!create.isPending}
              error={nameError ?? undefined}
              onChangeText={next => { setServerErrors(current => ({ ...current, name: undefined })); setName(next) }}
              onBlur={() => setTouched(current => ({ ...current, name: true }))}
            />
          </View>
          <View style={styles.field}>
            <MGTextField
              testID="admin-invite-email"
              label="E-mail"
              required
              placeholder="Ex.: ana@email.com"
              value={email}
              maxLength={INVITE_EMAIL_MAX}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              editable={!create.isPending}
              error={emailError ?? undefined}
              onChangeText={next => {
                setServerErrors(current => ({ ...current, email: undefined }))
                // Máscara: sem espaços e em minúsculas. Depois do primeiro toque, a validação acompanha a digitação.
                setEmail(maskInviteEmail(next))
              }}
              onBlur={() => setTouched(current => ({ ...current, email: true }))}
              onSubmitEditing={submit}
            />
          </View>
        </View>
        <View style={wide && !desktop ? styles.actionsWide : undefined}>
          <MGButton
            testID="admin-invite-submit"
            label="Enviar convite"
            fullWidth={!wide || desktop}
            style={wide && !desktop ? styles.submitWide : undefined}
            loading={create.isPending}
            onPress={submit}
          />
        </View>
      </View>
    </MGCard>
  )
}

function InviteItem({ invite, inline = false, busy, disabled, resending, cancelling, onResend, onCancel }: {
  invite: PendingAdminInvite
  /** 071: dados e ações numa linha (computador). */
  inline?: boolean
  busy: boolean
  disabled: boolean
  resending: boolean
  cancelling: boolean
  onResend: () => void
  onCancel: () => void
}) {
  const { colors, space } = useMGTheme()
  const title = invite.name ?? 'Primeiro admin'
  const sentBy = invite.source === 'bootstrap' ? 'pela configuração da API' : invite.invited_by_name ? `por ${invite.invited_by_name}` : ''
  const validity = invite.expired ? `Venceu em ${formatDay(invite.expires_at)}` : `Vale até ${formatDay(invite.expires_at)}`
  const summary = [title, invite.email, invite.expired ? 'Convite vencido' : 'Convite pendente', `Enviado em ${formatDay(invite.created_at)} ${sentBy}`.trim(), validity].join('. ')

  return (
    <MGCard testID={`admin-invite-${invite.id}`} accessibilityLabel={summary}>
      <View style={inline ? [styles.row, { gap: space[4] }] : { gap: space[3] }}>
        <View style={inline ? [styles.text, { gap: space[1] }] : { gap: space[1] }}>
          <MGText variant="title" numberOfLines={2}>{title}</MGText>
          <MGText variant="bodySmall" color="secondary" style={styles.email}>{invite.email}</MGText>
          <View style={[styles.badges, { gap: space[2], marginTop: space[1] }]}>
            {invite.expired
              ? <MGBadge label="Vencido" tone="warning" icon={<MGIcon name="clock" size={12} color={colors.feedback.warning} />} />
              : <MGBadge label="Pendente" tone="pending" icon={<MGIcon name="mail" size={12} color={colors.text.primary} />} />}
          </View>
          <MGText variant="caption" color="secondary">{`Enviado em ${formatDay(invite.created_at)} ${sentBy}`.trim()}</MGText>
          <MGText variant="caption" color={invite.expired ? 'warning' : 'secondary'}>{validity}</MGText>
        </View>
        <View style={[styles.itemActions, inline ? styles.itemActionsInline : null, { gap: space[2] }]}>
          <MGButton
            testID={`admin-invite-resend-${invite.id}`}
            label="Reenviar"
            accessibilityLabel={`Reenviar convite de ${invite.email}`}
            variant="secondary"
            fullWidth={false}
            disabled={disabled && !busy}
            loading={resending}
            onPress={onResend}
            style={inline ? undefined : styles.itemAction}
          />
          <MGButton
            testID={`admin-invite-cancel-${invite.id}`}
            label="Cancelar convite"
            accessibilityLabel={`Cancelar convite de ${invite.email}`}
            variant="destructive"
            fullWidth={false}
            disabled={disabled && !busy}
            loading={cancelling}
            onPress={onCancel}
            style={inline ? undefined : styles.itemAction}
          />
        </View>
      </View>
    </MGCard>
  )
}

function AdminItem({ admin }: { admin: AdminTeamMember }) {
  const { colors, space } = useMGTheme()
  return (
    <MGCard testID={`admin-team-member-${admin.id}`} accessibilityLabel={`${admin.name}. ${admin.email}. Admin ativo${admin.created_at ? ` desde ${formatDay(admin.created_at)}` : ''}`}>
      <View style={[styles.row, { gap: space[3], alignItems: 'flex-start' }]}>
        <MGIcon name="shield-check" size={20} color={colors.feedback.success} />
        <View style={[styles.text, { gap: space[1] }]}>
          <MGText variant="title" numberOfLines={2}>{admin.name}</MGText>
          <MGText variant="bodySmall" color="secondary" style={styles.email}>{admin.email}</MGText>
          {admin.created_at ? <MGText variant="caption" color="secondary">{`Admin desde ${formatDay(admin.created_at)}`}</MGText> : null}
        </View>
      </View>
    </MGCard>
  )
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  main: { flex: 1, minWidth: 0 },
  side: { flexShrink: 0 },
  itemActionsInline: { flexWrap: 'nowrap', flexShrink: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  email: { flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap' },
  fields: { flexDirection: 'row', flexWrap: 'wrap' },
  field: { flexGrow: 1, flexBasis: 260, minWidth: 0 },
  actionsWide: { alignItems: 'flex-end' },
  submitWide: { minWidth: 200 },
  itemActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  itemAction: { flexGrow: 1, flexBasis: 140 },
})
