import { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { MGErrorState } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { BandSheet, OnboardingStepper } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { providerOnboardingSteps, ProviderOnboardingStepId } from './providerOnboardingSteps'

type Props = {
  title: string
  subtitle?: string
  onBack?: () => void
  /** Passo da configuração (2 a 5). Sem passo, a tela é uma tarefa da conta (edição pelo perfil). */
  step?: ProviderOnboardingStepId
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  footer?: ReactNode
  children?: ReactNode
  /** Ilustração da faixa; `false` remove. */
  illustration?: ReactNode | false
  testID?: string
}

/**
 * Plano 057 (AC-01): telas de tarefa do profissional em `BandSheet` (faixa clara e
 * folha branca), com `StepProgress` "Passo X de 5 · Nome" nos passos da configuração
 * e o rodapé fixo fora da rolagem. No desktop a coluna fica em 760 px.
 */
export default function ProviderSetupShell({
  title,
  subtitle,
  onBack,
  step,
  loading = false,
  error,
  onRetry,
  footer,
  children,
  illustration,
  testID,
}: Props) {
  const { colors, space } = useMGTheme()
  const art = illustration === false
    ? undefined
    : illustration ?? <MGArtwork name="professional" width={88} height={96} />

  const body = loading ? (
    <View style={[styles.centered, { paddingVertical: space[10] }]} accessibilityLabel="Carregando">
      <ActivityIndicator size="large" color={colors.action.primary} />
    </View>
  ) : error ? (
    <View style={[styles.centered, { paddingVertical: space[6] }]}>
      <MGErrorState message={error} onRetry={onRetry} />
    </View>
  ) : children

  return (
    <View style={[styles.root, { backgroundColor: colors.surface.canvas }]}>
      <View style={styles.column}>
        <BandSheet
          testID={testID}
          title={title}
          subtitle={subtitle}
          onBack={onBack}
          illustration={art}
          scrollable
          footer={loading || error ? undefined : footer}
        >
          {step ? <OnboardingStepper testID="setup-step-progress" steps={providerOnboardingSteps} currentStepId={step} /> : null}
          {body}
        </BandSheet>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  column: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center' },
  centered: { alignItems: 'center', justifyContent: 'center' },
})
