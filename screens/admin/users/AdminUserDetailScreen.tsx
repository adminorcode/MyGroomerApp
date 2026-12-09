import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGBadge, MGButton, MGCard, MGDivider, MGIcon, MGIconButton, MGScreen, MGText } from '../../../design-system/components'
import type { MGIconName } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAdminUser } from '../../../hooks/useAdminUsers'
import type { AdminUsersStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import type { AdminNoticeStatus, AdminUserDetail } from '../../../services/adminUsers.service'
import { getErrorMessage } from '../../../utils/error'
import { formatMoney } from '../../../utils/formatMoney'
import { formatDisplayPhone } from '../../../utils/formatPhone'
import AccountActionPanel from './AccountActionPanel'
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_ORDER,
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

type Done = { action: 'suspend' | 'reactivate', notice: AdminNoticeStatus }

/** Detalhe da conta (065, AC-02 a AC-07). */
export default function AdminUserDetailScreen() {
  const { space } = useMGTheme()
  const wide = useWideNavigation()
  const navigation = useNavigation<StackNavigationProp<AdminUsersStackParamList, 'AdminUserDetail'>>()
  const { params } = useRoute<RouteProp<AdminUsersStackParamList, 'AdminUserDetail'>>()
  const { data, isPending, isError, error, refetch } = useAdminUser(params.userId)
  const [panel, setPanel] = useState<'suspend' | 'reactivate' | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminUsers'))

  return (
    <MGScreen
      scrollable
      loading={isPending}
      error={isError ? getErrorMessage(error) : null}
      onRetry={() => void refetch()}
      contentStyle={{ paddingTop: wide ? space[5] : space[3], gap: space[4] }}
    >
      {data ? (
        <>
          <Header user={data} onBack={goBack} />
          {done ? (
            <AuthNotice tone="success" testID="admin-user-action-done">
              {`${done.action === 'suspend' ? 'Conta suspensa.' : 'Conta reativada.'} Aviso por e-mail ${NOTICE_LABEL[done.notice]}.`}
            </AuthNotice>
          ) : null}
          <SituationCard
            user={data}
            panel={panel}
            onOpen={action => { setDone(null); setPanel(action) }}
            onClose={() => setPanel(null)}
            onDone={result => { setPanel(null); setDone(result) }}
          />
          <ContactCard user={data} />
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
      <View style={[styles.wrap, { gap: space[2] }]}>
        <MGBadge label={ROLE_LABEL[user.role]} tone="neutral" icon={<MGIcon name={user.role === 'provider' ? 'scissors' : 'paw-print'} size={12} color={colors.text.primary} />} />
        {user.suspension
          ? <MGBadge label="Suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
          : <MGBadge label="Ativa" tone="success" icon={<MGIcon name="check" size={12} color={colors.feedback.success} />} />}
      </View>
    </View>
  )
}

function Section({ title, icon, testID, children }: { title: string, icon: MGIconName, testID: string, children: ReactNode }) {
  const { colors, space } = useMGTheme()
  return (
    <MGCard testID={testID}>
      <View style={{ gap: space[3] }}>
        <View style={[styles.row, { gap: space[2] }]}>
          <MGIcon name={icon} size={18} color={colors.action.link} />
          <MGText variant="subheading" accessibilityRole="header" style={styles.flex}>{title}</MGText>
        </View>
        {children}
      </View>
    </MGCard>
  )
}

function Field({ label, value, testID }: { label: string, value: string, testID?: string }) {
  const { space } = useMGTheme()
  return (
    <View testID={testID} style={{ gap: space[0.5] }}>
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

function ContactCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  return (
    <Section title="Contato" icon="mail" testID="admin-user-contact">
      <View style={{ gap: space[3] }}>
        <Field label="E-mail" value={user.email} testID="admin-user-email" />
        <Field label="Telefone" value={user.phone_number ? formatDisplayPhone(user.phone_number) : 'Não informado'} testID="admin-user-phone" />
        {user.address ? <Field label="Endereço" value={user.address} /> : null}
        <Field label="Cadastro" value={formatDay(user.created_at)} />
        <Field label="E-mail confirmado" value={user.email_verified_at ? formatDay(user.email_verified_at) : 'Ainda não'} />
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
  const { colors, space } = useMGTheme()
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
        {provider.services.length === 0 ? <Muted>Nenhum serviço no cardápio.</Muted> : (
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
      <Section title="Área de atendimento" icon="map-pin" testID="admin-user-area">
        {provider.area.base_address ? (
          <View style={{ gap: space[3] }}>
            <Field label="Endereço base" value={provider.area.base_address} />
            <Field label="Raio" value={provider.area.radius_km === null ? 'Não definido' : `${provider.area.radius_km} km`} />
          </View>
        ) : <Muted>Endereço base ainda não informado.</Muted>}
      </Section>
      <Section title="Rotina" icon="calendar-days" testID="admin-user-routine">
        {provider.routine.length === 0 ? <Muted>Nenhum dia de atendimento definido.</Muted> : (
          <View role="list" aria-label="Rotina semanal" style={{ gap: space[2] }}>
            {provider.routine.map(day => {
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
    </>
  )
}

function BookingsCard({ user }: { user: AdminUserDetail }) {
  const { space } = useMGTheme()
  const counts = BOOKING_STATUS_ORDER.filter(status => user.booking_counts[status])
  return (
    <Section title="Atendimentos" icon="calendar-days" testID="admin-user-bookings">
      {counts.length === 0 ? <Muted>Nenhum atendimento ainda.</Muted> : (
        <View role="list" aria-label="Atendimentos por status" style={{ gap: space[2] }}>
          {counts.map(status => (
            <View key={status} role="listitem" testID={`admin-user-count-${status}`} style={[styles.row, { gap: space[3] }]}>
              <MGText variant="body" style={styles.flex}>{BOOKING_STATUS_LABEL[status] ?? status}</MGText>
              <MGText variant="label">{String(user.booking_counts[status])}</MGText>
            </View>
          ))}
        </View>
      )}
      <MGDivider space={space[1]} />
      <MGText variant="title" accessibilityRole="header">Pedidos abertos</MGText>
      {user.open_bookings.length === 0 ? <Muted testID="admin-user-open-empty">Nenhum pedido aberto.</Muted> : (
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

function HistoryCard({ user }: { user: AdminUserDetail }) {
  const { colors, space } = useMGTheme()
  return (
    <Section title="Histórico da conta" icon="file-text" testID="admin-user-history">
      {user.history.length === 0 ? <Muted testID="admin-user-history-empty">Nenhuma suspensão ou reativação registrada.</Muted> : (
        <View role="list" aria-label="Histórico da conta" style={{ gap: space[3] }}>
          {user.history.map((item, index) => {
            const action = HISTORY_ACTION[item.action] ?? { label: item.action, icon: 'info' as MGIconName }
            return (
              <View key={item.id} role="listitem" testID={`admin-user-history-${index}`} style={[styles.row, styles.top, { gap: space[3] }]}>
                <MGIcon name={action.icon} size={18} color={item.action === 'user.account.suspend' ? colors.feedback.error : colors.feedback.success} />
                <View style={[styles.flex, { gap: space[0.5] }]}>
                  <MGText variant="label">{action.label}</MGText>
                  <MGText variant="caption" color="secondary">{`${formatMoment(item.created_at)} · por ${item.actor_name}`}</MGText>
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
})
