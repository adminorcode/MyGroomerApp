import { StyleSheet, Text, View } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  /** Passo atual, a partir de 1. */
  current: number
  total: number
  /** Nome do passo atual: "Passo 2 de 5 · Serviços". */
  label: string
  /** Texto à direita, por exemplo "Local a seguir". */
  nextLabel?: string
  accessibilityLabel?: string
  testID?: string
}

/**
 * Plano 053, escopo 7: barra segmentada com "Passo X de N · Nome".
 * Rosa só no progresso (D-05); o resto do trilho fica em `border.subtle`.
 */
export default function StepProgress({ current, total, label, nextLabel, accessibilityLabel, testID }: Props) {
  const { colors, space, radius, fonts, textStyles } = useMGTheme()
  const steps = Math.max(1, total)
  const now = Math.min(Math.max(1, current), steps)
  const caption = { fontSize: textStyles.caption.fontSize, lineHeight: textStyles.caption.lineHeight, fontWeight: 'normal' as const }

  return (
    <View testID={testID} style={{ gap: space[2] }}>
      <View style={[styles.header, { gap: space[2] }]}>
        <Text style={[caption, { fontFamily: fonts.extrabold, color: colors.text.primary, flexShrink: 1 }]} numberOfLines={1}>
          {`Passo ${now} de ${steps} · ${label}`}
        </Text>
        {nextLabel ? (
          <Text style={[caption, { fontFamily: fonts.regular, color: colors.text.secondary, flexShrink: 1 }]} numberOfLines={1}>
            {nextLabel}
          </Text>
        ) : null}
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={accessibilityLabel ?? `Passo ${now} de ${steps}: ${label}`}
        accessibilityValue={{ min: 1, max: steps, now }}
        aria-valuemin={1}
        aria-valuemax={steps}
        aria-valuenow={now}
        style={[styles.track, { gap: space[1] }]}
      >
        {Array.from({ length: steps }, (_, index) => (
          <View
            key={index}
            testID={testID ? `${testID}-segment-${index + 1}` : undefined}
            style={{
              flex: 1,
              height: space[1],
              borderRadius: radius.pill,
              backgroundColor: index < now ? colors.action.primary : colors.border.subtle,
            }}
          />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  track: {
    flexDirection: 'row',
  },
})
