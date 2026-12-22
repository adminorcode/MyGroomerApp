import { isFocusVisible } from '../theme/focusVisible'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native'
import MGIcon from './MGIcon'
import { control, type MGControlSize } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  label: string
  accessibilityLabel?: string
  selected?: boolean
  disabled?: boolean
  onPress?: () => void
  variant?: 'filter' | 'choice'
  /** sm 32 (filtro em card) · md 44 (padrão) · lg 48. Área tocável ≥ 44 × 44. */
  size?: MGControlSize
  density?: 'regular' | 'compact'
  /** Ocupa a largura do pai. Usado quando os chips dividem a linha; o check some. */
  fill?: boolean
  accessibilityRole?: 'button' | 'radio'
  /** Contorno de erro quando o grupo ainda não tem escolha válida. */
  invalid?: boolean
  /** Item de uma lista: mostra o "x" e o toque remove. Quebra em até duas linhas em vez de cortar o nome. */
  removable?: boolean
  testID?: string
}

/**
 * D-04 (plano 053): a seleção nunca usa rosa. Selecionado = fundo branco, borda 2 px
 * `text.primary` e texto 800. Não selecionado = borda 1 px `border.subtle` e texto 600.
 */
export default function MGChip({
  label,
  accessibilityLabel,
  selected = false,
  disabled = false,
  onPress,
  size = 'md',
  density = 'regular',
  fill = false,
  accessibilityRole = 'button',
  invalid = false,
  removable = false,
  testID,
}: Props) {
  const { colors, space, fonts, textStyles } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const metrics = control[size]
  const touchPad = Math.max(0, Math.ceil((control.touch - metrics.height) / 2))
  const stretch = density === 'compact' || fill

  const showError = invalid && !selected && !disabled
  const borderWidth = selected || showError ? 2 : 1
  const borderColor = disabled
    ? colors.border.subtle
    : showError
      ? colors.feedback.error
      : selected
        ? colors.text.primary
        : colors.border.subtle
  const labelColor = disabled ? colors.state.disabledText : colors.text.primary
  const inset = (density === 'compact' ? space[2] : space[3]) - (borderWidth - 1)

  return (
    <Pressable
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        selected,
        disabled,
        ...(accessibilityRole === 'radio' ? { checked: selected } : {}),
      }}
      aria-selected={selected}
      aria-checked={accessibilityRole === 'radio' ? selected : undefined}
      disabled={disabled || !onPress}
      onPress={onPress}
      onFocus={(event) => setFocused(isFocusVisible(event))}
      onBlur={() => setFocused(false)}
      style={[
        styles.touch,
        stretch ? styles.fill : null,
        removable ? styles.removable : null,
        { paddingVertical: touchPad, minHeight: control.touch, width: stretch ? '100%' : undefined },
      ]}
    >
      {({ pressed }) => (
        <View
          testID={testID ? `${testID}-box` : undefined}
          style={[
            styles.chip,
            {
              height: removable ? undefined : metrics.height,
              minHeight: metrics.height,
              maxHeight: removable ? undefined : metrics.height,
              paddingHorizontal: inset,
              borderRadius: metrics.radius,
              borderWidth,
              borderColor,
              backgroundColor: disabled
                ? colors.state.disabledSurface
                : pressed
                  ? colors.surface.canvas
                  : colors.surface.default,
              gap: space[1],
            },
            focused && !disabled
              ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle)
              : null,
          ]}
        >
          {selected && !disabled && !fill ? (
            <MGIcon name="check" size={14} color={colors.text.primary} strokeWidth={3} />
          ) : null}
          <Text
            numberOfLines={removable ? 2 : 1}
            style={{
              color: labelColor,
              fontFamily: selected && !disabled ? fonts.extrabold : fonts.semibold,
              fontWeight: 'normal',
              fontSize: textStyles.label.fontSize,
              lineHeight: textStyles.label.lineHeight,
              flexShrink: 1,
            }}
          >
            {label}
          </Text>
          {removable ? <MGIcon name="x" size={14} color={labelColor} strokeWidth={2.5} /> : null}
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  touch: {
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fill: {
    alignSelf: 'stretch',
  },
  removable: {
    maxWidth: '100%',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
