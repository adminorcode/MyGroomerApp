import { ReactNode, useState } from 'react'
import { Pressable, PressableProps, StyleSheet, View, ViewStyle } from 'react-native'
import { control, type MGControlSize } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

type Props = Omit<PressableProps, 'children'> & {
  icon: ReactNode
  accessibilityLabel: string
  /** Caixa visível sm 32 · md 44 (padrão) · lg 48. A área tocável fica ≥ 44 × 44 sem hitSlop. */
  size?: MGControlSize
  /** `ghost`: sem fundo. `outline`: branco com borda `border.subtle` (voltar do StepFooter). */
  variant?: 'ghost' | 'outline'
}

export default function MGIconButton({
  icon,
  accessibilityLabel,
  disabled = false,
  size = 'md',
  variant = 'ghost',
  style,
  onFocus,
  onBlur,
  ...props
}: Props) {
  const { colors } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const metrics = control[size]
  const outer = Math.max(control.touch, metrics.height)

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onFocus={(event) => {
        setFocused(true)
        onFocus?.(event)
      }}
      onBlur={(event) => {
        setFocused(false)
        onBlur?.(event)
      }}
      style={[styles.touch, { minWidth: outer, minHeight: outer }, style as ViewStyle]}
      {...props}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.box,
            {
              width: metrics.height,
              height: metrics.height,
              borderRadius: metrics.radius,
              borderWidth: variant === 'outline' ? 1 : 0,
              borderColor: colors.border.subtle,
              backgroundColor: pressed && !disabled
                ? colors.surface.canvas
                : variant === 'outline' ? colors.surface.default : 'transparent',
              opacity: disabled ? 0.5 : 1,
            },
            focused && !disabled
              ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle)
              : null,
          ]}
        >
          {icon}
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  touch: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
})
