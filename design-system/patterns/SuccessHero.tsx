import { ReactNode } from 'react'
import { Image, ImageSourcePropType, StyleSheet, View, ViewStyle } from 'react-native'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

const DEFAULT_ILLUSTRATION = require('../../assets/registration/mascot.png')

type Props = {
  title: string
  message?: string
  /** Mascote colorido dentro do círculo branco. */
  illustration?: ImageSourcePropType
  /** Conteúdo da folha branca abaixo da faixa (resumo, botões). */
  children?: ReactNode
  style?: ViewStyle
  testID?: string
}

/**
 * Plano 053, escopo 7 e D-06: tela de sucesso em rosa. Faixa `action.primary` com
 * círculo branco e mascote, título e mensagem brancos; folha branca de raio 20 abaixo.
 */
export default function SuccessHero({ title, message, illustration = DEFAULT_ILLUSTRATION, children, style, testID }: Props) {
  const { colors, space, radius } = useMGTheme()
  const circle = 140

  return (
    <View testID={testID} style={[styles.root, { backgroundColor: colors.surface.canvas }, style]}>
      <View
        testID={testID ? `${testID}-band` : undefined}
        style={[styles.band, { backgroundColor: colors.action.primary, padding: space[4], paddingBottom: space[10], gap: space[3] }]}
      >
        <View style={[styles.circle, { width: circle, height: circle, borderRadius: radius.pill, backgroundColor: colors.surface.default }]}>
          <Image source={illustration} accessibilityElementsHidden aria-hidden resizeMode="contain" style={{ width: circle - space[8], height: circle - space[8] }} />
        </View>
        <MGText variant="heading" color="inverse" accessibilityRole="header" style={styles.center}>{title}</MGText>
        {message ? <MGText variant="body" color="inverse" style={[styles.center, styles.message]}>{message}</MGText> : null}
      </View>
      {children ? (
        <View
          style={[styles.sheet, {
            marginTop: -space[5],
            backgroundColor: colors.surface.default,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingTop: space[6],
            paddingHorizontal: space[4],
            paddingBottom: space[5],
            gap: space[4],
          }]}
        >
          {children}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {},
  band: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  message: {
    maxWidth: 300,
  },
  sheet: {},
})
