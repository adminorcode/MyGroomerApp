import { ReactNode, useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import AuthNotice from '../../../components/auth/AuthNotice'
import { MGBadge, MGButton, MGCard, MGDivider, MGErrorState, MGIcon, MGIconButton, MGScreen, MGText } from '../../../design-system/components'
import type { MGIconName } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useAuthorizedImage } from '../../../hooks/useAuthorizedImage'
import { useAdminReport } from '../../../hooks/useReports'
import type { AdminReportsStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import type { AdminNoticeStatus } from '../../../services/adminUsers.service'
import { adminReportPhotoPath, AdminReportDetail, ReportDecision } from '../../../services/reports.service'
import { getErrorMessage } from '../../../utils/error'
import { NOTICE_LABEL } from '../users/adminUsersModel'
import ReportDecisionPanel from './ReportDecisionPanel'
import {
  BOOKING_STATUS_LABEL,
  CATEGORY_BADGE,
  DECISION_COPY,
  formatMoment,
  HISTORY_ACTION,
  PARTY_ROLE_LABEL,
  STATUS_LABEL,
} from './adminReportsModel'

type Done = { decision: ReportDecision, notice?: AdminNoticeStatus }

/** Detalhe da denúncia (067, AC-05 a AC-07): relato, fotos, alvo, partes, decisões e histórico. */
export default function AdminReportDetailScreen() {
  const { space } = useMGTheme()
  const wide = useWideNavigation()
  const navigation = useNavigation<StackNavigationProp<AdminReportsStackParamList, 'AdminReportDetail'>>()
  const { params } = useRoute<RouteProp<AdminReportsStackParamList, 'AdminReportDetail'>>()
  const { data, isPending, isError, error, refetch } = useAdminReport(params.reportId)

  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminReports'))

  return (
    <MGScreen
      scrollable
      loading={isPending}
      error={isError ? getErrorMessage(error) : null}
      onRetry={() => void refetch()}
      contentStyle={{ paddingTop: wide ? space[5] : space[3], gap: space[4] }}
    >
      {data ? <ReportDetailBody report={data} onBack={goBack} /> : null}
    </MGScreen>
  )
}

/** 071: a mesma denúncia no painel ao lado da lista (computador). */
export function ReportDetailPane({ reportId, onBack }: { reportId: string, onBack: () => void }) {
  const { colors, space } = useMGTheme()
  const { data, isPending, isError, error, refetch } = useAdminReport(reportId)
  if (isPending) {
    return (
      <View accessibilityLabel="Carregando" style={[styles.row, { justifyContent: 'center', paddingVertical: space[8] }]}>
        <ActivityIndicator size="large" color={colors.action.primary} />
      </View>
    )
  }
  if (isError || !data) {
    return <MGCard><MGErrorState message={getErrorMessage(error)} onRetry={() => void refetch()} /></MGCard>
  }
  return <View style={{ gap: space[4] }}><ReportDetailBody report={data} onBack={onBack} /></View>
}

function ReportDetailBody({ report: data, onBack: goBack }: { report: AdminReportDetail, onBack: () => void }) {
  const [panel, setPanel] = useState<ReportDecision | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  return (
        <>
          <Header report={data} onBack={goBack} />
          {done ? (
            <AuthNotice tone="success" testID="admin-report-action-done">
              {done.decision === 'suspend' && done.notice
                ? `${DECISION_COPY.suspend.done} Aviso por e-mail ${NOTICE_LABEL[done.notice]}.`
                : DECISION_COPY[done.decision].done}
            </AuthNotice>
          ) : null}
          <DecisionCard
            report={data}
            panel={panel}
            onOpen={decision => { setDone(null); setPanel(decision) }}
            onClose={() => setPanel(null)}
            onDone={result => { setPanel(null); setDone(result) }}
          />
          <StatementCard report={data} />
          <PhotosCard report={data} />
          <TargetCard report={data} />
          <PartiesCard report={data} />
          <HistoryCard report={data} />
        </>
  )
}

function Header({ report, onBack }: { report: AdminReportDetail, onBack: () => void }) {
  const { colors, space } = useMGTheme()
  const category = CATEGORY_BADGE[report.category]
  const status = STATUS_LABEL[report.status]
  return (
    <View testID="admin-report-detail" style={{ gap: space[2] }}>
      <View style={[styles.row, { gap: space[1], marginLeft: -space[2] }]}>
        <MGIconButton
          testID="admin-report-back"
          accessibilityLabel="Voltar para as denúncias"
          icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
          onPress={onBack}
        />
        <MGText variant="label" color="secondary">Denúncias</MGText>
      </View>
      <MGText variant="heading" accessibilityRole="header">{`Denúncia de ${category.label.toLowerCase()}`}</MGText>
      <View style={[styles.wrap, { gap: space[2] }]}>
        <MGBadge label={category.label} tone={category.tone} />
        <MGBadge label={status.badge} tone={status.tone} />
        <MGBadge label={report.target_type === 'booking' ? 'Alvo: atendimento' : 'Alvo: conta'} tone="neutral" />
      </View>
      <MGText variant="bodySmall" color="secondary">{`Enviada em ${formatMoment(report.created_at)}`}</MGText>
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

function DecisionCard({ report, panel, onOpen, onClose, onDone }: {
  report: AdminReportDetail
  panel: ReportDecision | null
  onOpen: (decision: ReportDecision) => void
  onClose: () => void
  onDone: (result: Done) => void
}) {
  const { space } = useMGTheme()
  const decision = report.decision
  const suspended = Boolean(report.reported.suspended_at)
  return (
    <Section title="Decisão" icon="shield-check" testID="admin-report-decision">
      {decision ? (
        <View style={{ gap: space[3] }}>
          <Field label="Situação" value={`${STATUS_LABEL[decision.status].badge} em ${formatMoment(decision.decided_at)}`} testID="admin-report-decided" />
          <Field label="Motivo" value={decision.reason} testID="admin-report-decision-reason" />
          {decision.decided_by_name ? <Field label="Por" value={decision.decided_by_name} /> : null}
          <Muted>A denúncia não pode ser reaberta. O relato e as fotos continuam guardados.</Muted>
        </View>
      ) : (
        <Muted>Aberta: arquive ou conclua com motivo. A suspensão cautelar é opcional e só acontece se você decidir.</Muted>
      )}
      {suspended ? (
        <AuthNotice tone="info" testID="admin-report-suspended">
          {`A conta de ${report.reported.name} está suspensa.${report.reported.suspension_reason ? ` Motivo: ${report.reported.suspension_reason}` : ''} A reativação é feita na seção Usuários.`}
        </AuthNotice>
      ) : null}
      {panel ? (
        <ReportDecisionPanel report={report} decision={panel} onCancel={onClose} onDone={onDone} />
      ) : report.status === 'open' ? (
        <View style={[styles.actions, { gap: space[3] }]}>
          <MGButton testID="admin-report-archive" label="Arquivar" variant="secondary" fullWidth={false} style={styles.action} onPress={() => onOpen('archive')} />
          <MGButton testID="admin-report-conclude" label="Concluir" variant="primary" fullWidth={false} style={styles.action} onPress={() => onOpen('conclude')} />
          {suspended ? null : (
            <MGButton testID="admin-report-suspend" label="Suspender conta denunciada" variant="destructive" style={styles.wide} onPress={() => onOpen('suspend')} />
          )}
        </View>
      ) : null}
    </Section>
  )
}

function StatementCard({ report }: { report: AdminReportDetail }) {
  return (
    <Section title="Relato" icon="file-text" testID="admin-report-statement">
      <MGText testID="admin-report-description" variant="body" style={styles.breakable}>{report.description}</MGText>
      <Muted>O relato fica como foi enviado: ninguém edita nem apaga.</Muted>
    </Section>
  )
}

function ReportPhoto({ reportId, photoId, index }: { reportId: string, photoId: string, index: number }) {
  const { colors, radius } = useMGTheme()
  const uri = useAuthorizedImage(adminReportPhotoPath(reportId, photoId))
  return (
    <View testID={`admin-report-photo-${index}`} style={[styles.photo, { borderRadius: radius.md, borderColor: colors.border.subtle, backgroundColor: colors.surface.canvas }]}>
      {uri ? (
        <Image source={{ uri }} resizeMode="contain" style={[styles.photoImage, { borderRadius: radius.md }]} accessibilityLabel={`Foto ${index + 1} da denúncia`} />
      ) : (
        <ActivityIndicator accessibilityLabel={`Carregando foto ${index + 1}`} color={colors.action.primary} />
      )}
    </View>
  )
}

function PhotosCard({ report }: { report: AdminReportDetail }) {
  const { space } = useMGTheme()
  return (
    <Section title="Fotos" icon="image" testID="admin-report-photos">
      {report.photos.length === 0 ? <Muted testID="admin-report-photos-empty">Nenhuma foto enviada.</Muted> : (
        <View role="list" aria-label="Fotos da denúncia" style={[styles.wrap, { gap: space[3] }]}>
          {report.photos.map((photo, index) => (
            <View key={photo.id} role="listitem">
              <ReportPhoto reportId={report.id} photoId={photo.id} index={index} />
            </View>
          ))}
        </View>
      )}
    </Section>
  )
}

function TargetCard({ report }: { report: AdminReportDetail }) {
  const { space } = useMGTheme()
  const booking = report.booking
  return (
    <Section title={report.target_type === 'booking' ? 'Atendimento denunciado' : 'Conta denunciada'} icon={report.target_type === 'booking' ? 'calendar-days' : 'user'} testID="admin-report-target">
      {booking ? (
        <View style={{ gap: space[3] }}>
          {report.target_type === 'account' ? <Muted>Denúncia feita a partir deste atendimento:</Muted> : null}
          <Field label="Serviço" value={booking.service_name ?? 'Não informado'} />
          <Field label="Data" value={formatMoment(booking.scheduled_at)} />
          <Field label="Situação" value={booking.status ? BOOKING_STATUS_LABEL[booking.status] ?? booking.status : 'Não informada'} />
          <Field label="Tutor" value={booking.customer_name ?? 'Não informado'} />
          <Field label="Profissional" value={booking.provider_name ?? 'Não informado'} />
          {booking.pet_name ? <Field label="Pet" value={booking.pet_name} /> : null}
          <Field label="Referência" value={`#${booking.id.slice(0, 8).toUpperCase()}`} />
        </View>
      ) : (
        <Muted>Denúncia feita pelo perfil público do profissional, sem atendimento.</Muted>
      )}
    </Section>
  )
}

function PartiesCard({ report }: { report: AdminReportDetail }) {
  const { colors, space } = useMGTheme()
  const reported = report.reported
  const others = reported.reports_against - 1
  return (
    <Section title="Pessoas envolvidas" icon="user" testID="admin-report-parties">
      <View testID="admin-report-reported" style={{ gap: space[2] }}>
        <View style={[styles.wrap, { gap: space[2], alignItems: 'center' }]}>
          <MGText variant="title">{`Denunciado: ${reported.name}`}</MGText>
          {reported.suspended_at
            ? <MGBadge label="Suspensa" tone="error" icon={<MGIcon name="ban" size={12} color={colors.feedback.error} />} />
            : <MGBadge label="Ativa" tone="success" />}
        </View>
        <MGText variant="bodySmall" color="secondary" style={styles.breakable}>{`${PARTY_ROLE_LABEL[reported.role]} · ${reported.email}`}</MGText>
        <MGText variant="bodySmall" color="secondary" testID="admin-report-others">
          {others <= 0 ? 'Nenhuma outra denúncia contra esta conta.' : others === 1 ? '1 outra denúncia contra esta conta.' : `${others} outras denúncias contra esta conta.`}
        </MGText>
      </View>
      <MGDivider space={space[1]} />
      <View testID="admin-report-reporter" style={{ gap: space[1] }}>
        <MGText variant="title">{`Quem denunciou: ${report.reporter.name}`}</MGText>
        <MGText variant="bodySmall" color="secondary" style={styles.breakable}>{`${PARTY_ROLE_LABEL[report.reporter.role]} · ${report.reporter.email}`}</MGText>
        <Muted>A pessoa denunciada não vê a denúncia nem quem denunciou.</Muted>
      </View>
    </Section>
  )
}

function HistoryCard({ report }: { report: AdminReportDetail }) {
  const { colors, space } = useMGTheme()
  return (
    <Section title="Histórico da denúncia" icon="clock-3" testID="admin-report-history">
      {report.history.length === 0 ? <Muted testID="admin-report-history-empty">Nenhuma decisão registrada.</Muted> : (
        <View role="list" aria-label="Histórico da denúncia" style={{ gap: space[3] }}>
          {report.history.map((item, index) => {
            const action = HISTORY_ACTION[item.action] ?? { label: item.action, icon: 'info' as MGIconName }
            return (
              <View key={item.id} role="listitem" testID={`admin-report-history-${index}`} style={[styles.row, styles.top, { gap: space[3] }]}>
                <MGIcon name={action.icon} size={18} color={item.action === 'report.abuse.suspend_account' ? colors.feedback.error : colors.action.link} />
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
  breakable: { flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
  action: { flexGrow: 1, flexBasis: 140 },
  wide: { flexBasis: '100%' },
  photo: { width: 160, height: 160, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoImage: { width: '100%', height: '100%' },
})
