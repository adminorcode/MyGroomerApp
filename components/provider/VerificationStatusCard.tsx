import { ActivityIndicator, View } from 'react-native'
import { MGBadge, MGButton, MGIcon, MGText } from '../../design-system/components'
import type { MGBadgeTone, MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useProviderVerification } from '../../hooks/useProviderVerification'
import { ProviderVerificationStatus } from '../../services/providerVerification.service'
import { useAuthStore } from '../../store/authStore'
import { getErrorMessage } from '../../utils/error'

type Copy = { label: string; tone: MGBadgeTone; icon: MGIconName; message: string }

// Plano 058, AC-06: nenhum texto promete prazo de resposta.
const COPY: Record<ProviderVerificationStatus, Copy> = {
  not_submitted: {
    label: 'Não enviado',
    tone: 'neutral',
    icon: 'send',
    message: 'Conclua a configuração e envie o cadastro para validação no último passo.',
  },
  pending: {
    label: 'Em análise',
    tone: 'pending',
    icon: 'clock',
    message: 'Nossa equipe está revisando seus dados. Você recebe a resposta por e-mail.',
  },
  approved: {
    label: 'Aprovado',
    tone: 'success',
    icon: 'shield-check',
    message: 'Cadastro validado pela equipe. O selo Verificado aparece no seu perfil público.',
  },
  changes_requested: {
    label: 'Com pendência',
    tone: 'warning',
    icon: 'circle-alert',
    message: 'A equipe pediu ajustes. Corrija os dados e envie de novo.',
  },
}

const shortDate = (iso: string | null) => {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}

/**
 * Plano 058, AC-02: situação da validação do cadastro (Em análise, Aprovado,
 * Com pendência com o motivo, Não enviado). Busca a situação sozinho; fora do papel
 * profissional não aparece.
 */
export default function VerificationStatusCard() {
  const { colors, space, radius } = useMGTheme()
  const role = useAuthStore((state) => state.user?.role)
  const isProvider = role === 'provider'
  const query = useProviderVerification(isProvider)

  if (!isProvider) return null

  const situation = query.data
  const copy = situation ? COPY[situation.status] : null
  const submitted = shortDate(situation?.submitted_at ?? null)
  const decided = shortDate(situation?.decided_at ?? null)
  const dateLine = situation?.status === 'pending' && submitted
    ? `Enviado em ${submitted}`
    : (situation?.status === 'approved' || situation?.status === 'changes_requested') && decided
      ? `Decidido em ${decided}`
      : null

  return (
    <View
      testID="verification-status-card"
      accessibilityLabel={copy ? `Validação do cadastro: ${copy.label}` : 'Validação do cadastro'}
      style={{
        backgroundColor: colors.surface.default,
        borderWidth: 1,
        borderColor: colors.border.subtle,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <MGIcon name={copy?.icon ?? 'shield-check'} size={20} color={colors.text.primary} />
        <MGText variant="title" style={{ flex: 1, minWidth: 0 }}>Validação do cadastro</MGText>
        {copy ? <MGBadge label={copy.label} tone={copy.tone} /> : null}
      </View>
      {query.isLoading ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Carregando a situação do cadastro" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <ActivityIndicator size="small" color={colors.action.primary} />
          <MGText variant="bodySmall" color="secondary">Carregando a situação do cadastro</MGText>
        </View>
      ) : query.isError ? (
        <View style={{ gap: space[2] }}>
          <MGText variant="bodySmall" color="error" accessibilityRole="alert">{getErrorMessage(query.error)}</MGText>
          <MGButton label="Tentar novamente" variant="secondary" size="sm" fullWidth={false} onPress={() => { void query.refetch() }} />
        </View>
      ) : copy ? (
        <View style={{ gap: space[1] }}>
          <MGText variant="bodySmall" color="secondary">{copy.message}</MGText>
          {situation?.status === 'changes_requested' && situation.reason ? (
            <View style={{ backgroundColor: colors.feedback.warningSurface, borderRadius: radius.md, padding: space[3], gap: space[0.5] }}>
              <MGText variant="label">Motivo</MGText>
              <MGText variant="bodySmall">{situation.reason}</MGText>
            </View>
          ) : null}
          {dateLine ? <MGText variant="caption" color="secondary">{dateLine}</MGText> : null}
        </View>
      ) : null}
    </View>
  )
}
