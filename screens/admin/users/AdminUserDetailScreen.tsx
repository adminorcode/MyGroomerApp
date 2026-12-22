import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGBadge, MGButton, MGCard, MGDataTable, MGDivider, MGIcon, MGIconButton, MGScreen, MGText } from '../../../design-system/components'
import type { MGDataTableColumn, MGIconName } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminUser } from '../../../hooks/useAdminUsers'
import type { AdminUsersStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import type { AdminNoticeStatus, AdminUserDetail } from '../../../services/adminUsers.service'
import { getErrorMessage } from '../../../utils/error'
import { formatMoney } from '../../../utils/formatMoney'
import { formatDisplayPhone } from '../../../utils/formatPhone'
import AccountActionPanel from './AccountActionPanel'
import EditAccountPanel from './EditAccountPanel'
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_ORDER,
  changedList,
  FIELD_LABEL,
  formatDay,
  formatMoment,
  HISTORY_ACTION,
  NOTICE_LABEL,
  OPEN_BOOKING_LABEL,
  petLine,
  ROLE_LABEL,
  routineLine,
  VERIFICATION_LABEL,
} from './adminUsersModel'

type Done = { action: 'suspend' | 'reactivate', notice: AdminNoticeStatus } | { action: 'edit', changed: string[] }

/** Detalhe da conta (065, AC-02 a AC-07). */
export default function AdminUserDetailScreen() {
  const { space } = useMGTheme()
  const wide = useWideNavigation()
  const desktop = useDesktopLayout()
  const navigation = useNavigation<StackNavigationProp<AdminUsersStackParamList, 'AdminUserDetail'>>()
  const { params } = useRoute<RouteProp<AdminUsersStackParamList, 'AdminUserDetail'>>()
  const { data, isPending, isError, error, refetch } = useAdminUser(params.userId)
  const [panel, setPanel] = useState<'suspend' | 'reactivate' | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [editing, setEditing] = useState(false)

  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminUsers'))

  const situation = data ? (
    <SituationCard
      user={data}
      panel={panel}
      onOpen={action => { setDone(null); setEditing(false); setPanel(action) }}
      onClose={() => setPanel(null)}
      onDone={result => { setPanel(null); setDone(result) }}
    />
  ) : null
  const notice = done ? (
    <AuthNotice tone="success" testID="admin-user-action-done">
      {done.action === 'edit'
        ? (done.changed.length > 0 ? `Dados atualizados: ${changedList(done.changed)}.` : 'Nenhum dado foi alterado.')
        : `${done.action === 'suspend' ? 'Conta suspensa.' : 'Conta reativada.'} Aviso por e-mail ${NOTICE_LABEL[done.notice]}.`}
    </AuthNotice>
  ) : null
  const contact = data ? (
    <ContactCard
      user={data}
      editing={editing}
      onEdit={() => { setDone(null); setPanel(null); setEditing(true) }}
      onCancel={() => setEditing(false)}
      onDone={changed => { setEditing(false); setDone({ action: 'edit', changed }) }}
    />
  ) : null

  return (
    <MGScreen
      width={desktop ? 'wide' : undefined}
      scrollable
      loading={isPending}
      error={isError ? getErrorMessage(error) : null}
      onRetry={() => void refetch()}
      contentStyle={{ paddingTop: desktop ? space[6] : wide ? space[5] : space[3], gap: desktop ? space[5] : space[4] }}
    >
      {data && desktop ? (
        // 072: no computador, ficha em duas colunas — dados à esquerda; situação, área e rotina à direita.
        <>
          <Header user={data} onBack={goBack} />
          {notice}
          <BookingStats user={data} />
          <View style={[styles.columns, { gap: space[5] }]}>
            <View style={[styles.flex, { gap: space[5] }]}>
              {contact}
              {data.role === 'customer' ? <PetsCard user={data} /> : <ProviderProfile user={data} />}
              <BookingsCard user={data} />
              <HistoryCard user={data} />
            </View>
            <View style={[styles.side, { gap: space[5] }]}>
              {situation}
              {data.role === 'provider' && data.provider ? <><AreaCard user={data} /><RoutineCard user={data} /></> : null}
            </View>
          </View>
        </>
      ) : data ? (
        <>
          <Header user={data} onBack={goBack} />
          {notice}
          {situation}
          {contact}
          {data.role === 'customer' ? <PetsCard user={data} /> : <ProviderCards user={data} />}
          <BookingsCard user={data} />
          <HistoryCard user={data} />
        </>
      ) : null}
    </MGScreen>
  )
}

function Header({ user, onBack }: { user: AdminUserDetail, onBack: () => void }) {
  const { colors, space } = useMGTheme()
  return (
    <View testID="admin-user-detail" style={{ gap: space[2] }}>
      <View style={[styles.row, { gap: space[1], marginLeft: -space[2] }]}>
        <MGIconButton
          testID="admin-user-back"
          accessibilityLabel="Voltar para a busca"
          icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
          onPress={onBack}
        />
        <MGText variant="label" color="secondary">Usuários</MGText>
      </View>
      <MGText variant="heading" accessibilityRole="header">{user.name}</MGText>
      <View style={[styles.wrap, { gap: space[2], alignItems: 'center' }]}>
        <MGBadge label={ROLE_LABEL[user.role]} tone="neutral" icon={<MGIcon name={user.role === 'provider' ? 'scissors' : 'paw-print'} size={12} color={colors.text.primary} />} />
        {user.suspension
          ? <MGBadge label="Suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
          : <MGBadge label="Ativa" tone="success" icon={<MGIcon name="check" size={12} color={colors.feedback.success} />} />}
        <MGText variant="bodySmall" color="secondary">{`${user.email} · cadastro em ${formatDay(user.created_at)}`}</MGText>
      </View>
    </View>
  )
}

function Section({ title, icon, testID, action, children }: { title: string, icon: MGIconName, testID: string, action?: ReactNode, children: ReactNode }) {
  const { colors, space } = useMGTheme()
  return (
    <MGCard testID={testID}>
      <View style={{ gap: space[3] }}>
        <View style={[styles.row, { gap: space[2] }]}>
          <MGIcon name={icon} size={18} color={colors.action.link} />
          <MGText variant="subheading" accessibilityRole="header" style={styles.flex}>{title}</MGText>
          {action}
        </View>
        {children}
      </View>
    </MGCard>
  )
}

function Field({ label, value, testID, cell = false }: { label: string, value: string, testID?: string, cell?: boolean }) {
  const { space } = useMGTheme()
  return (
    <View testID={testID} style={[{ gap: space[0.5] }, cell ? styles.gridCell : null]}>
      <MGText variant="caption" color="secondary">{label}</MGText>
      <MGText variant="body" style={styles.breakable}>{value}</MGText>
    </View>
  )
}

function Muted({ children, testID }: { children: string, testID?: string }) {
  return <MGText testID={testID} variant="bodySmall" color="secondary">{children}</MGText>
}

function SituationCard({ user, panel, onOpen, onClose, onDone }: {
  user: AdminUserDetail
  panel: 'suspend' | 'reactivate' | null
  onOpen: (action: 'suspend' | 'reactivate') => void
  onClose: () => void
  onDone: (result: Done) => void
}) {
  const { space } = useMGTheme()
  const suspension = user.suspension
  return (
    <Section title="Situação da conta" icon="shield-check" testID="admin-user-situation">
      {suspension ? (
        <View style={{ gap: space[3] }}>
          <Field label="Situação" value={`Suspensa desde ${formatMoment(suspension.suspended_at)}`} testID="admin-user-suspended-since" />
          <Field label="Motivo" value={suspension.reason} testID="admin-user-suspension-reason" />
          {suspension.suspended_by_name ? <Field label="Suspensa por" value={suspension.suspended_by_name} /> : null}
          <Muted>A pessoa não consegue entrar e perdeu a sessão aberta. Os pedidos abertos continuam como estavam.</Muted>
        </View>
      ) : (
        <Muted>{`Conta ativa: a pessoa entra normalmente${user.role === 'provider' ? ' e aparece na busca dos tutores' : ''}.`}</Muted>
      )}
      {user.last_notice ? (
        <Muted testID="admin-user-last-notice">{`Último aviso por e-mail ${NOTICE_LABEL[user.last_notice.status]} em ${formatMoment(user.last_notice.recorded_at)}.`}</Muted>
      ) : null}
      {panel ? (
        <AccountActionPanel user={user} action={panel} onCancel={onClose} onDone={onDone} />
      ) : suspension ? (
        <MGButton testID="admin-user-reactivate" label="Reativar conta" variant="primary" onPress={() => onOpen('reactivate')} />
      ) : (
        <MGButton testID="admin-user-suspend" label="Suspender conta" variant="destructive" onPress={() => onOpen('suspend')} />
      )}
    </Section>
  )
}

function ContactCard({ user, editing, onEdit, onCancel, onDone }: {
  user: AdminUserDetail
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onDone: (changed: string[]) => void
}) {
  const { space } = useMGTheme()
  const desktop = useDesktopLayout()
  if (editing) return <EditAccountPanel user={user} onCancel={onCancel} onDone={onDone} />
  return (
    <Section
      title="Dados da conta"
      icon="user"
      testID="admin-user-contact"
      action={<MGButton testID="admin-user-edit" label="Editar" variant="secondary" size="sm" fullWidth={false} onPress={onEdit} />}
    >
      <View style={desktop ? [styles.grid, { rowGap: space[4], columnGap: space[6] }] : { gap: space[3] }}>
        <Field cell={desktop} label="E-mail" value={user.email} testID="admin-user-email" />
        <Field cell={desktop} label="Telefone" value={user.phone_number ? formatDisplayPhone(user.phone_number) : 'Não informado'} testID="admin-user-phone" />
        {user.address ? <Field cell={desktop} label="Endereço" value={user.address} /> : null}
        <Field cell={desktop} label="Cadastro" value={formatDay(user.created_at)} />
        <Field cell={desktop} label="E-mail confirmado" value={user.email_verified_at ? formatDay(user.email_verified_at) : 'Ainda não'} />
      </View>
    </Section>
  )
}

function PetsCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  const pets = user.pets ?? []
  return (
    <Section title="Pets" icon="paw-print" testID="admin-user-pets">
      {pets.length === 0 ? <Muted>Nenhum pet cadastrado.</Muted> : (
        <View role="list" aria-label="Pets" style={{ gap: space[3] }}>
          {pets.map(pet => (
            <View key={pet.id} role="listitem" style={{ gap: space[0.5] }}>
              <MGText variant="title">{pet.name}</MGText>
              <MGText variant="bodySmall" color="secondary">{petLine(pet)}</MGText>
            </View>
          ))}
        </View>
      )}
    </Section>
  )
}

function ProviderCards({ user }: { user: AdminUserDetail }) {
  if (!user.provider) return <ProviderProfile user={user} />
  return (
    <>
      <ProviderProfile user={user} />
      <AreaCard user={user} />
      <RoutineCard user={user} />
    </>
  )
}

/** Perfil profissional e serviços (no computador, serviços em tabela). */
function ProviderProfile({ user }: { user: AdminUserDetail }) {
  const { colors, space } = useMGTheme()
  const desktop = useDesktopLayout()
  const provider = user.provider
  if (!provider) {
    return (
      <Section title="Perfil profissional" icon="scissors" testID="admin-user-provider">
        <Muted>Perfil profissional ainda não criado.</Muted>
      </Section>
    )
  }
  const verification = VERIFICATION_LABEL[provider.verification_status]
  return (
    <>
      <Section title="Perfil profissional" icon="scissors" testID="admin-user-provider">
        <View style={[styles.wrap, { gap: space[2] }]}>
          <MGBadge label={verification.label} tone={verification.tone} />
          {provider.is_verified
            ? <MGBadge label="Verificado" tone="success" icon={<MGIcon name="badge-check" size={12} color={colors.feedback.success} />} />
            : <MGBadge label="Sem selo" tone="neutral" />}
        </View>
        <Field label="Tipos de profissional" value={provider.professional_types.length ? provider.professional_types.join(', ') : 'Nenhum informado'} />
      </Section>
      <Section title="Serviços" icon="sparkles" testID="admin-user-services">
        {provider.services.length === 0 ? <Muted>Nenhum serviço no cardápio.</Muted> : desktop ? (
          <MGDataTable
            label="Serviços"
            columns={SERVICE_COLUMNS}
            rows={provider.services}
            rowKey={service => service.id}
            rowLabel={service => `${service.name}, ${service.is_active ? 'ativo' : 'pausado'}, ${service.price === null ? 'por porte' : formatMoney(service.price)}`}
          />
        ) : (
          <View role="list" aria-label="Serviços" style={{ gap: space[3] }}>
            {provider.services.map(service => (
              <View key={service.id} role="listitem" style={[styles.row, { gap: space[3] }]}>
                <MGText variant="body" style={styles.flex}>{service.name}</MGText>
                {service.is_active ? null : <MGBadge label="Pausado" tone="neutral" />}
                <MGText variant="label">{service.price === null ? 'Por porte' : formatMoney(service.price)}</MGText>
              </View>
            ))}
          </View>
        )}
      </Section>
    </>
  )
}

type ProviderService = NonNullable<AdminUserDetail['provider']>['services'][number]
const SERVICE_COLUMNS: MGDataTableColumn<ProviderService>[] = [
  { key: 'name', header: 'Serviço', flex: 1, render: service => <MGText variant="label" numberOfLines={1}>{service.name}</MGText> },
  { key: 'status', header: 'Situação', width: 120, render: service => <MGBadge label={service.is_active ? 'Ativo' : 'Pausado'} tone={service.is_active ? 'success' : 'neutral'} /> },
  { key: 'price', header: 'Preço', width: 120, align: 'right', render: service => <MGText variant="label">{service.price === null ? 'Por porte' : formatMoney(service.price)}</MGText> },
]

function AreaCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  const area = user.provider?.area
  return (
    <Section title="Área de atendimento" icon="map-pin" testID="admin-user-area">
      {area?.base_address ? (
        <View style={{ gap: space[3] }}>
          <Field label="Endereço base" value={area.base_address} />
          <Field label="Raio" value={area.radius_enabled === false ? 'Desligado' : area.radius_km === null ? 'Não definido' : `${area.radius_km} km`} />
        </View>
      ) : <Muted>Endereço base ainda não informado.</Muted>}
    </Section>
  )
}

function RoutineCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  const routine = user.provider?.routine ?? []
  return (
    <Section title="Rotina" icon="calendar-days" testID="admin-user-routine">
      {routine.length === 0 ? <Muted>Nenhum dia de atendimento definido.</Muted> : (
        <View role="list" aria-label="Rotina semanal" style={{ gap: space[2] }}>
          {routine.map(day => {
            const line = routineLine(day)
            return (
              <View key={day.weekday} role="listitem" style={[styles.row, styles.top, { gap: space[3] }]}>
                <MGText variant="label" style={styles.weekday}>{line.day}</MGText>
                <MGText variant="bodySmall" color="secondary" style={styles.flex}>{line.hours}</MGText>
              </View>
            )
          })}
        </View>
      )}
    </Section>
  )
}

/** 072: números do topo da ficha no computador (atendimentos por status). */
function BookingStats({ user }: { user: AdminUserDetail }) {
  const { colors, space, radius } = useMGTheme()
  const total = Object.values(user.booking_counts).reduce((sum, count) => sum + count, 0)
  const tiles = [
    { key: 'total', label: 'Atendimentos', value: total, testID: 'admin-user-count-total' },
    { key: 'open', label: 'Pedidos abertos', value: user.open_bookings.length, testID: 'admin-user-count-open' },
    ...BOOKING_STATUS_ORDER.filter(status => user.booking_counts[status])
      .map(status => ({ key: status, label: BOOKING_STATUS_LABEL[status] ?? status, value: user.booking_counts[status], testID: `admin-user-count-${status}` })),
  ]
  return (
    <View testID="admin-user-stats" role="list" aria-label="Resumo dos atendimentos" style={[styles.row, styles.stretch, { gap: space[3] }]}>
      {tiles.map(tile => (
        <View
          key={tile.key}
          testID={tile.testID}
          role="listitem"
          aria-label={`${tile.label}: ${tile.value}`}
          style={[styles.tile, { gap: space[1], padding: space[4], borderRadius: radius.lg, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }]}
        >
          <MGText variant="caption" caps color="secondary" numberOfLines={2}>{tile.label}</MGText>
          <MGText variant="heading">{String(tile.value)}</MGText>
        </View>
      ))}
    </View>
  )
}

function BookingsCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  const desktop = useDesktopLayout()
  const counts = BOOKING_STATUS_ORDER.filter(status => user.booking_counts[status])
  return (
    <Section title="Atendimentos" icon="calendar-days" testID="admin-user-bookings">
      {/* No computador, os totais por status ficam nos números do topo da ficha. */}
      {desktop ? null : counts.length === 0 ? <Muted>Nenhum atendimento ainda.</Muted> : (
        <View role="list" aria-label="Atendimentos por status" style={{ gap: space[2] }}>
          {counts.map(status => (
            <View key={status} role="listitem" testID={`admin-user-count-${status}`} style={[styles.row, { gap: space[3] }]}>
              <MGText variant="body" style={styles.flex}>{BOOKING_STATUS_LABEL[status] ?? status}</MGText>
              <MGText variant="label">{String(user.booking_counts[status])}</MGText>
            </View>
          ))}
        </View>
      )}
      {desktop ? null : <MGDivider space={space[1]} />}
      <MGText variant="title" accessibilityRole="header">Pedidos abertos</MGText>
      {user.open_bookings.length === 0 ? <Muted testID="admin-user-open-empty">Nenhum pedido aberto.</Muted> : desktop ? (
        <View style={{ gap: space[2] }}>
          <MGDataTable
            testID="admin-user-open-bookings"
            label="Pedidos abertos"
            columns={openBookingColumns(user.role === 'provider' ? 'Tutor' : 'Profissional')}
            rows={user.open_bookings}
            rowKey={booking => booking.id}
            rowLabel={booking => [booking.service_name ?? 'Serviço', formatMoment(booking.scheduled_at), booking.counterpart_name, booking.pet_name, OPEN_BOOKING_LABEL[booking.status] ?? booking.status].filter(Boolean).join(', ')}
          />
          {user.suspension ? <Muted>Estes pedidos não mudaram com a suspensão. Trate cada um com o tutor e o profissional.</Muted> : null}
        </View>
      ) : (
        <View testID="admin-user-open-bookings" role="list" aria-label="Pedidos abertos" style={{ gap: space[3] }}>
          {user.open_bookings.map(booking => (
            <View key={booking.id} role="listitem" style={{ gap: space[1] }}>
              <View style={[styles.row, styles.top, { gap: space[2] }]}>
                <MGText variant="label" style={styles.flex}>{booking.service_name ?? 'Serviço'}</MGText>
                <MGBadge label={OPEN_BOOKING_LABEL[booking.status] ?? booking.status} tone="info" />
              </View>
              <MGText variant="bodySmall" color="secondary">
                {[formatMoment(booking.scheduled_at), booking.counterpart_name ? `${user.role === 'provider' ? 'Tutor' : 'Profissional'}: ${booking.counterpart_name}` : null, booking.pet_name ? `Pet: ${booking.pet_name}` : null].filter(Boolean).join(' · ')}
              </MGText>
            </View>
          ))}
          {user.suspension ? <Muted>Estes pedidos não mudaram com a suspensão. Trate cada um com o tutor e o profissional.</Muted> : null}
        </View>
      )}
    </Section>
  )
}

type OpenBooking = AdminUserDetail['open_bookings'][number]
const openBookingColumns = (counterpart: string): MGDataTableColumn<OpenBooking>[] => [
  { key: 'when', header: 'Quando', width: 170, render: booking => <MGText variant="bodySmall">{formatMoment(booking.scheduled_at)}</MGText> },
  { key: 'service', header: 'Serviço', flex: 1, render: booking => <MGText variant="label" numberOfLines={1}>{booking.service_name ?? 'Serviço'}</MGText> },
  { key: 'counterpart', header: counterpart, flex: 1, render: booking => <MGText variant="bodySmall" numberOfLines={1}>{booking.counterpart_name ?? '—'}</MGText> },
  { key: 'pet', header: 'Pet', width: 110, render: booking => <MGText variant="bodySmall" numberOfLines={1}>{booking.pet_name ?? '—'}</MGText> },
  { key: 'status', header: 'Status', width: 150, render: booking => <MGBadge label={OPEN_BOOKING_LABEL[booking.status] ?? booking.status} tone="info" /> },
]

function HistoryCard({ user }: { user: AdminUserDetail }) {
  const { colors, space } = useMGTheme()
  return (
    <Section title="Histórico da conta" icon="file-text" testID="admin-user-history">
      {user.history.length === 0 ? <Muted testID="admin-user-history-empty">Nenhuma alteração registrada.</Muted> : (
        <View role="list" aria-label="Histórico da conta" style={{ gap: space[3] }}>
          {user.history.map((item, index) => {
            const action = HISTORY_ACTION[item.action] ?? { label: item.action, icon: 'info' as MGIconName }
            return (
              <View key={item.id} role="listitem" testID={`admin-user-history-${index}`} style={[styles.row, styles.top, { gap: space[3] }]}>
                <MGIcon name={action.icon} size={18} color={item.action === 'user.account.suspend' ? colors.feedback.error : item.action === 'user.account.update' ? colors.action.link : colors.feedback.success} />
                <View style={[styles.flex, { gap: space[0.5] }]}>
                  <MGText variant="label">{action.label}</MGText>
                  <MGText variant="caption" color="secondary">{`${formatMoment(item.created_at)} · por ${item.actor_name}`}</MGText>
                  {item.action === 'user.account.update' && item.changes ? (
                    <MGText variant="bodySmall" style={styles.breakable}>
                      {`Alterou: ${changedList(Object.keys(item.changes).filter(key => key in FIELD_LABEL))}`}
                    </MGText>
                  ) : null}
                  {item.reason ? <MGText variant="bodySmall" style={styles.breakable}>{`Motivo: ${item.reason}`}</MGText> : null}
                </View>
              </View>
            )
          })}
        </View>
      )}
    </Section>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  weekday: { width: 72 },
  breakable: { flexShrink: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  side: { width: 380, flexShrink: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { flexGrow: 1, flexBasis: 220, minWidth: 200 },
  // Todos os números numa linha; o rótulo quebra em duas se faltar espaço.
  tile: { flex: 1, minWidth: 0, borderWidth: 1, justifyContent: 'space-between' },
  stretch: { alignItems: 'stretch' },
})
