import { ReactNode } from 'react'
import { Image, ImageSourcePropType, StyleSheet, View, ViewStyle } from 'react-native'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

// Pendente (plano 053): o mascote branco do canvas ainda não tem arquivo próprio.
// Até lá, o padrão é o mascote colorido com `tintColor` branco (silhueta).
const DEFAULT_MASCOT = require('../../assets/registration/mascot.png')

type Props = {
  title: string
  subtitle?: string
  /** Linha acima do título, por exemplo o logotipo. */
  top?: ReactNode
  /**
   * Imagem do mascote. Sem prop usa o mascote atual tingido de branco.
   * Com uma imagem já branca, passe `tintMascot={false}`.
   */
  mascot?: ImageSourcePropType | null
  tintMascot?: boolean
  mascotSize?: number
  children?: ReactNode
  style?: ViewStyle
  testID?: string
}

/**
 * Plano 053, escopo 7 e D-06: faixa rosa cheia (`action.primary`) com texto e mascote
 * brancos. Só em marcos: boas-vindas, entrada, confirmação de e-mail e sucesso.
 * Branco sobre #C42D6F: 5,31:1.
 */
export default function MilestoneHeader({
  title,
  subtitle,
  top,
  mascot,
  tintMascot,
  mascotSize = 160,
  children,
  style,
  testID,
}: Props) {
  const { colors, space } = useMGTheme()
  const source = mascot === undefined ? DEFAULT_MASCOT : mascot
  const tint = tintMascot ?? mascot === undefined

  return (
    <View
      testID={testID}
      style={[styles.band, { backgroundColor: colors.action.primary, padding: space[4], paddingTop: space[6], gap: space[2] }, style]}
    >
      {top}
      {source ? (
        <Image
          testID={testID ? `${testID}-mascot` : undefined}
          source={source}
          accessibilityElementsHidden
          aria-hidden
          resizeMode="contain"
          style={{ width: mascotSize, height: mascotSize, tintColor: tint ? colors.text.inverse : undefined }}
        />
      ) : null}
      <MGText variant="heading" color="inverse" accessibilityRole="header" style={styles.center}>{title}</MGText>
      {subtitle ? <MGText variant="body" color="inverse" style={styles.center}>{subtitle}</MGText> : null}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  band: {
    alignItems: 'center',
    overflow: 'hidden',
  },
  center: {
    textAlign: 'center',
  },
})
