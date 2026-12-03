import { isFocusVisible } from '../theme/focusVisible'
import { ReactNode, useState } from 'react'
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { control } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  label: string
  description?: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  /** Campo revelado quando marcado (por exemplo, a descrição de uma alergia). */
  children?: ReactNode
  style?: ViewStyle
  testID?: string
}

/**
 * Plano 053, escopo 7: caixa de seleção em `text.primary`. Desmarcada = borda 1 px
 * `border.control` (3,59:1). Marcada = fundo `text.primary` com check branco.
 * Linha com área tocável ≥ 44.
 */
export default function CheckboxRow({ label, description, checked, onChange, disabled = false, children, style, testID }: Props) {
  const { colors, space, radius } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const box = space[5]

  return (
    <View testID={testID} style={[{ gap: space[2] }, style]}>
      <Pressable
        testID={testID ? `${testID}-toggle` : undefined}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked, disabled }}
        aria-checked={checked}
        disabled={disabled}
        onPress={() => onChange(!checked)}
        onFocus={(event) => setFocused(isFocusVisible(event))}
        onBlur={() => setFocused(false)}
        style={[styles.row, { minHeight: control.touch, gap: space[3], paddingVertical: space[3] }]}
      >
        <View
          testID={testID ? `${testID}-box` : undefined}
          style={[
            styles.box,
            {
              width: box,
              height: box,
              borderRadius: radius.sm,
              borderWidth: checked ? 0 : 1,
              borderColor: colors.border.control,
              backgroundColor: disabled
                ? colors.state.disabledSurface
                : checked ? colors.text.primary : colors.surface.default,
            },
            focused && !disabled
              ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle)
              : null,
          ]}
        >
          {checked ? <MGIcon name="check" size={14} strokeWidth={3} color={colors.text.inverse} /> : null}
        </View>
        <View style={styles.text}>
          <MGText variant="label" style={disabled ? { color: colors.state.disabledText } : undefined}>{label}</MGText>
          {description ? <MGText variant="caption" color="secondary">{description}</MGText> : null}
        </View>
      </Pressable>
      {checked && children ? <View testID={testID ? `${testID}-reveal` : undefined}>{children}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
})
