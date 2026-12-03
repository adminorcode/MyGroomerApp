import { ReactNode } from 'react'
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native'
import MGIcon from '../components/MGIcon'
import MGIconButton from '../components/MGIconButton'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'
import { layout } from '../../constants/theme'

type Props = {
  title: string
  subtitle?: string
  onBack?: () => void
  /** Ilustração à direita da faixa (mascote colorido). */
  illustration?: ReactNode
  /** Altura da faixa; com ilustração o canvas usa 184, sem ela 140. */
  bandHeight?: number
  children: ReactNode
  /** Rodapé fixo fora da rolagem, por exemplo um `StepFooter`. */
  footer?: ReactNode
  scrollable?: boolean
  style?: ViewStyle
  testID?: string
}

/**
 * Plano 053, escopo 7 e D-06: tela de tarefa com faixa clara (`surface.band`) e
 * folha branca de raio 20 sobreposta. Texto da faixa em `text.primary`.
 * No desktop, faixa e folha ficam limitadas a `layout.contentMaxWidth` e centralizadas.
 */
export default function BandSheet({
  title,
  subtitle,
  onBack,
  illustration,
  bandHeight,
  children,
  footer,
  scrollable = false,
  style,
  testID,
}: Props) {
  const { colors, space, radius } = useMGTheme()
  const height = bandHeight ?? (illustration ? 184 : 140)
  const sheetPadding = { paddingTop: space[5], paddingHorizontal: space[4], paddingBottom: space[4], gap: space[4] }

  return (
    <View testID={testID} style={[styles.root, { backgroundColor: colors.surface.canvas }, style]}>
      <View
        testID={testID ? `${testID}-band` : undefined}
        style={[styles.band, { minHeight: height, backgroundColor: colors.surface.band, paddingTop: space[2], paddingHorizontal: space[2], paddingBottom: space[8] }]}
      >
        {onBack ? (
          <MGIconButton
            accessibilityLabel="Voltar"
            icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
            onPress={onBack}
            style={styles.back}
          />
        ) : null}
        <View style={[styles.text, { paddingHorizontal: space[2], paddingTop: space[1], gap: space[1], maxWidth: illustration ? '62%' : '100%' }]}>
          <MGText variant="heading" accessibilityRole="header">{title}</MGText>
          {subtitle ? <MGText variant="bodySmall" color="secondary">{subtitle}</MGText> : null}
        </View>
        {illustration ? (
          <View pointerEvents="none" style={[styles.illustration, { right: space[2], bottom: space[5] }]}>
            {illustration}
          </View>
        ) : null}
      </View>
      <View
        testID={testID ? `${testID}-sheet` : undefined}
        style={[
          styles.sheet,
          {
            marginTop: -space[5],
            backgroundColor: colors.surface.default,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
          },
          SHEET_SHADOW,
        ]}
      >
        {scrollable ? (
          <ScrollView style={styles.fill} contentContainerStyle={sheetPadding} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.fill, sheetPadding]}>{children}</View>
        )}
        {footer}
      </View>
    </View>
  )
}

// Sombra para cima, só no web (RN-web aceita boxShadow); no nativo a folha fica sem sombra.
const SHEET_SHADOW = { boxShadow: '0px -6px 16px rgba(73, 47, 53, 0.06)' } as unknown as ViewStyle

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
  },
  band: {
    position: 'relative',
    overflow: 'hidden',
  },
  back: {
    alignSelf: 'flex-start',
  },
  text: {},
  illustration: {
    position: 'absolute',
  },
  sheet: {
    flex: 1,
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
  },
})
