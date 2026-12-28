import { ReactNode, Ref } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'
import { MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import AuthBrandMark from './AuthBrandMark'

// Mesmo recurso do `MilestoneHeader` (plano 053): o mascote atual tingido de branco
// enquanto o mascote branco do canvas não tem arquivo próprio.
const MASCOT = require('../../assets/registration/mascot.png')
const CAT_MASCOT = require('../../assets/reference/AS-21-mascote-gato.png')

/** Largura da coluna de conteúdo no desktop; no celular a coluna ocupa a tela. */
export const AUTH_COLUMN = 448

type Props = {
  /**
   * `side`: marca em linha, título e subtítulo à esquerda e mascote à direita (Login, Verificação).
   * `hero`: marca empilhada e os mascotes cão e gato no centro (Boas-vindas).
   */
  variant?: 'side' | 'hero'
  title?: string
  subtitle?: string
  children: ReactNode
  scrollRef?: Ref<KeyboardAwareScrollView>
  testID?: string
}

/**
 * Plano 055 (AC-01, D-06): marco de acesso. Faixa rosa cheia (`action.primary`) com texto e
 * mascote brancos e folha branca de raio 20 sobreposta. Tudo rola junto, para o botão
 * principal continuar alcançável com o teclado aberto.
 */
export default function AuthMilestoneLayout({ variant = 'side', title, subtitle, children, scrollRef, testID }: Props) {
  const { colors, space, radius } = useMGTheme()
  const hero = variant === 'hero'
  const mascot = hero ? 136 : 116

  const band = hero ? (
    <View style={[styles.column, styles.center, { maxWidth: AUTH_COLUMN + space[4], gap: space[3], paddingTop: space[10], paddingBottom: space[10] }]}>
      <AuthBrandMark layout="stacked" />
      <View style={{ flexDirection: 'row' }}>
        <Image testID="auth-mascot" source={MASCOT} accessibilityElementsHidden aria-hidden resizeMode="contain" style={{ width: mascot, height: mascot, tintColor: colors.text.inverse }} />
        <Image testID="auth-mascot-cat" source={CAT_MASCOT} accessibilityElementsHidden aria-hidden resizeMode="contain" style={{ width: mascot, height: mascot, tintColor: colors.text.inverse }} />
      </View>
    </View>
  ) : (
    <View style={[styles.column, { maxWidth: AUTH_COLUMN + space[4], minHeight: 212 - space[2], paddingBottom: space[10] }]}>
      <View style={{ minHeight: space[12] - space[1], justifyContent: 'center', paddingHorizontal: space[2] }}>
        <AuthBrandMark />
      </View>
      <View style={{ paddingHorizontal: space[2], paddingTop: space[1.5], paddingRight: mascot + space[2], gap: space[1.5] }}>
        {title ? <MGText variant="heading" color="inverse" accessibilityRole="header">{title}</MGText> : null}
        {subtitle ? <MGText variant="bodySmall" color="inverse">{subtitle}</MGText> : null}
      </View>
      <Image
        testID="auth-mascot"
        source={MASCOT}
        accessibilityElementsHidden
        aria-hidden
        resizeMode="contain"
        style={[styles.sideMascot, { width: mascot, height: mascot, right: 0, bottom: space[6] + space[0.5], tintColor: colors.text.inverse }]}
      />
    </View>
  )

  return (
    <SafeAreaView testID={testID} style={[styles.fill, { backgroundColor: colors.action.primary }]} edges={['top', 'left', 'right']}>
      <KeyboardAwareScrollView
        ref={scrollRef}
        style={[styles.fill, { backgroundColor: colors.surface.default }]}
        contentContainerStyle={styles.grow}
        keyboardShouldPersistTaps="handled"
        extraScrollHeight={space[6]}
        enableOnAndroid
      >
        <View
          testID={testID ? `${testID}-band` : 'auth-milestone-band'}
          style={{ backgroundColor: colors.action.primary, paddingTop: space[2], paddingHorizontal: hero ? space[4] : space[2] }}
        >
          {band}
        </View>
        <View
          testID={testID ? `${testID}-sheet` : 'auth-milestone-sheet'}
          style={[
            styles.sheet,
            {
              marginTop: -space[5],
              backgroundColor: colors.surface.default,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingTop: space[6],
              paddingHorizontal: space[4],
              // Folga final: o último link continua inteiro com texto ampliado a 200%.
              paddingBottom: space[12],
            },
          ]}
        >
          <View style={[styles.column, styles.grow, { gap: space[4] }]}>{children}</View>
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    minHeight: 0,
  },
  grow: {
    flexGrow: 1,
  },
  column: {
    width: '100%',
    maxWidth: AUTH_COLUMN,
    alignSelf: 'center',
    position: 'relative',
  },
  center: {
    alignItems: 'center',
  },
  sideMascot: {
    position: 'absolute',
  },
  sheet: {
    flexGrow: 1,
  },
})
