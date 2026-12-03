import { isFocusVisible } from '../theme/focusVisible'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native'
import MGIcon, { MGIconName } from '../components/MGIcon'
import MGText from '../components/MGText'
import { control } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  label: string
  description?: string
  icon?: MGIconName
  /** Tamanho do ícone. Padrão: 24 em coluna e 20 em linha (ex.: porte em 16/22/28). */
  iconSize?: number
  selected?: boolean
  disabled?: boolean
  onPress?: () => void
  /** `row`: ícone e texto lado a lado (48). `column`: ícone acima do texto (porte, espécie). */
  layout?: 'row' | 'column'
  accessibilityRole?: 'radio' | 'checkbox' | 'button'
  style?: ViewStyle
  testID?: string
}

/**
 * Plano 053, escopo 7 e D-04: opção de formulário. Selecionada = fundo branco,
 * borda 2 px `text.primary` e texto 800. Não selecionada = borda 1 px `border.subtle`.
 */
export default function OptionCard({
  label,
  description,
  icon,
  iconSize,
  selected = false,
  disabled = false,
  onPress,
  layout = 'row',
  accessibilityRole = 'radio',
  style,
  testID,
}: Props) {
  const { colors, space, fonts, textStyles } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const borderWidth = selected && !disabled ? 2 : 1
  const column = layout === 'column'
  const inset = space[3] - (borderWidth - 1)
  const color = disabled ? colors.state.disabledText : colors.text.primary

  return (
    <Pressable
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      accessibilityState={{ selected, checked: accessibilityRole === 'button' ? undefined : selected, disabled }}
      aria-checked={accessibilityRole === 'button' ? undefined : selected}
      disabled={disabled || !onPress}
      onPress={onPress}
      onFocus={(event) => setFocused(isFocusVisible(event))}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.card,
        column ? styles.column : styles.row,
        {
          minHeight: column ? control.lg.height + space[6] : control.lg.height,
          padding: inset,
          gap: column ? space[1.5] : space[2],
          borderRadius: control.md.radius,
          borderWidth,
          borderColor: selected && !disabled ? colors.text.primary : colors.border.subtle,
          backgroundColor: disabled
            ? colors.state.disabledSurface
            : pressed ? colors.surface.canvas : colors.surface.default,
        },
        focused && !disabled
          ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle)
          : null,
        style,
      ]}
    >
      {icon ? (
        column ? (
          // Faixa de ícone com altura fixa e base alinhada: rótulos ficam na mesma linha
          // mesmo com ícones de tamanhos diferentes (porte 16/22/28).
          <View style={[styles.iconBand, { height: Math.max(iconSize ?? 24, 28) }]}>
            <MGIcon name={icon} size={iconSize ?? 24} color={color} />
          </View>
        ) : (
          <MGIcon name={icon} size={iconSize ?? 20} color={color} />
        )
      ) : null}
      <View style={column ? styles.columnText : styles.rowText}>
        <Text
          testID={testID ? `${testID}-label` : undefined}
          numberOfLines={2}
          style={{
            color,
            fontFamily: selected && !disabled ? fonts.extrabold : fonts.semibold,
            fontWeight: 'normal',
            fontSize: textStyles.label.fontSize,
            lineHeight: textStyles.label.lineHeight,
            textAlign: column ? 'center' : 'left',
          }}
        >
          {label}
        </Text>
        {description ? (
          <MGText variant="caption" color="secondary" style={column ? styles.centerText : undefined}>{description}</MGText>
        ) : null}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  column: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  iconBand: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  columnText: {
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
})
