import { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { MGIcon, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Tone = 'error' | 'success' | 'info'

type Props = {
  tone: Tone
  children: ReactNode
  /** Erro e sucesso anunciam com `role=alert`; informação usa região viva educada. */
  announce?: boolean
  testID?: string
}

const ICONS: Record<Tone, MGIconName> = { error: 'circle-alert', success: 'check', info: 'info' }

/** Plano 055 (AC-03): aviso no topo da folha, com ícone e texto, como no quadro "Login — erro". */
export default function AuthNotice({ tone, children, announce = tone !== 'info', testID }: Props) {
  const { colors, space, radius } = useMGTheme()
  const surface = tone === 'error' ? colors.feedback.errorSurface : tone === 'success' ? colors.feedback.successSurface : colors.feedback.infoSurface
  const ink = tone === 'error' ? colors.feedback.error : tone === 'success' ? colors.feedback.success : colors.feedback.info
  return (
    <View
      testID={testID}
      accessibilityRole={announce ? 'alert' : undefined}
      accessibilityLiveRegion={announce ? 'assertive' : 'polite'}
      style={[styles.row, { gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: surface }]}
    >
      <MGIcon name={ICONS[tone]} size={18} color={ink} />
      <MGText variant="bodySmall" color={tone} style={styles.text}>{children}</MGText>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
})
