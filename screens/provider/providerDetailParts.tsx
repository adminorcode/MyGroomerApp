import { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { MGBadge, MGBadgeTone, MGIcon, MGIconButton, MGText } from '../../design-system/components'
import MGAvatar from '../../design-system/components/MGAvatar'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

/**
 * Plano 057 (parte A): peças comuns da agenda, do detalhe e da ficha do profissional no padrão v1.1.
 * Cabeçalho de tarefa com voltar, título de seção fora do card, grade de fatos e avatar do pet.
 */

type IconName = Parameters<typeof MGIcon>[0]['name']

export type StatusBadgeConfig = { label: string, tone: MGBadgeTone, icon: IconName }

/** Status do agendamento com texto e ícone (a cor não é a única informação). */
export const BOOKING_STATUS_BADGE: Record<string, StatusBadgeConfig> = {
  pending_confirmation: { label: 'Pendente', tone: 'info', icon: 'clock-3' },
  confirmed: { label: 'Confirmado', tone: 'confirmed', icon: 'check' },
  en_route: { label: 'Em deslocamento', tone: 'info', icon: 'navigation' },
  in_progress: { label: 'Em andamento', tone: 'info', icon: 'navigation' },
  completed: { label: 'Concluído', tone: 'success', icon: 'badge-check' },
  cancelled: { label: 'Cancelado', tone: 'neutral', icon: 'ban' },
}

const BADGE_ICON_COLOR: Record<MGBadgeTone, 'info' | 'success' | 'warning' | 'error' | 'primary'> = {
  pending: 'warning',
  confirmed: 'success',
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'error',
  neutral: 'primary',
}

export function StatusBadge({ config }: { config: StatusBadgeConfig }) {
  const { colors } = useMGTheme()
  const iconColor = {
    info: colors.feedback.info,
    success: colors.feedback.success,
    warning: colors.feedback.warning,
    error: colors.feedback.error,
    primary: colors.text.primary,
  }[BADGE_ICON_COLOR[config.tone]]
  return <MGBadge label={config.label} tone={config.tone} icon={<MGIcon name={config.icon} size={12} color={iconColor} strokeWidth={2.5} />} />
}

export function bookingStatusBadge(status: string): StatusBadgeConfig {
  return BOOKING_STATUS_BADGE[status] ?? { label: status, tone: 'neutral', icon: 'info' }
}

/** Cabeçalho das telas de tarefa: voltar só com ícone e título Nunito 800. */
export function TaskHeader({ title, onBack, subtitle }: { title: string, onBack: () => void, subtitle?: string }) {
  const { colors, space } = useMGTheme()
  return (
    <View style={[styles.header, { paddingHorizontal: space[2], paddingTop: space[2], paddingBottom: space[2], gap: space[1] }]}>
      <MGIconButton
        accessibilityLabel="Voltar"
        icon={<MGIcon name="chevron-left" size={24} color={colors.text.primary} />}
        onPress={onBack}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <MGText variant="subheading" accessibilityRole="header">{title}</MGText>
        {subtitle ? <MGText variant="bodySmall" color="secondary">{subtitle}</MGText> : null}
      </View>
    </View>
  )
}

/** Título de seção fora do card, como no canvas (Serviço solicitado, Pet, Saúde e cuidados, Tutor). */
export function SectionTitle({ children }: { children: string }) {
  const { space } = useMGTheme()
  return (
    <MGText variant="title" accessibilityRole="header" style={{ marginBottom: space[2], paddingHorizontal: space[1] }}>
      {children}
    </MGText>
  )
}

/**
 * Seção com título fora do card e papel `group` nomeado (leitor de tela anuncia a seção).
 * `titleInside`: o conteúdo já traz o próprio título (ex.: PetCareSection).
 */
export function InfoSection({ title, children, titleInside }: { title: string, children: ReactNode, titleInside?: boolean }) {
  const { space } = useMGTheme()
  return (
    <View role="group" aria-label={title} accessibilityLabel={title} style={{ marginTop: space[2] }}>
      {titleInside ? null : <SectionTitle>{title}</SectionTitle>}
      {children}
    </View>
  )
}

export type Fact = { label: string, value: string, wide?: boolean }

/** Grade de fatos em duas colunas: rótulo em caption e valor em body. "Não informado" fica em secundário. */
export function FactGrid({ facts }: { facts: Fact[] }) {
  const { space } = useMGTheme()
  return (
    <View style={[styles.grid, { rowGap: space[3] }]}>
      {facts.map(fact => {
        const missing = /^(Não informad[oa]|Nenhuma observação)$/.test(fact.value)
        return (
          <View key={fact.label} style={fact.wide ? styles.factWide : styles.fact}>
            <MGText variant="caption" color="secondary">{fact.label}</MGText>
            <MGText variant="body" color={missing ? 'secondary' : 'primary'}>{fact.value}</MGText>
          </View>
        )
      })}
    </View>
  )
}

/** Linha com ícone à esquerda (serviço, data, endereço). */
export function IconLine({ icon, children, secondary }: { icon: IconName, children: ReactNode, secondary?: boolean }) {
  const { colors, space } = useMGTheme()
  return (
    <View style={[styles.line, { gap: space[2] }]}>
      <MGIcon name={icon} size={16} color={colors.text.secondary} />
      <MGText variant="bodySmall" color={secondary ? 'secondary' : 'primary'} style={styles.lineText}>{children}</MGText>
    </View>
  )
}

/** Avatar do pet: foto quando houver; sem foto, círculo `surface.band` com a pata em `action.primary`. */
export function PetAvatar({ uri, name, size = 56 }: { uri?: string | null, name: string, size?: number }) {
  const { colors } = useMGTheme()
  if (uri) return <MGAvatar uri={uri} name={name} kind="pet" size={size} />
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface.band, alignItems: 'center', justifyContent: 'center' }}
    >
      <MGIcon name="paw-print" size={Math.round(size * 0.4)} color={colors.action.primary} />
    </View>
  )
}

export function formatAgeYears(years?: number | null) {
  if (years == null || !Number.isFinite(years)) return 'Não informado'
  if (years === 1) return '1 ano'
  return `${years} anos`
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  fact: { width: '50%', minWidth: 120, gap: 2, paddingRight: 8 },
  factWide: { width: '100%', gap: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-start' },
  lineText: { flex: 1 },
})
