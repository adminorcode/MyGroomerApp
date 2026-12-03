import { useState } from 'react'
import { Pressable, StyleSheet, ViewStyle } from 'react-native'
import { MGIcon, MGTextField } from '../../design-system/components'
import type { MGTextFieldProps } from '../../design-system/components/MGTextField'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Props = Omit<MGTextFieldProps, 'secureTextEntry' | 'trailing'> & {
  /** Bloqueia o olho durante o envio. */
  toggleDisabled?: boolean
}

/**
 * Plano 055: campo de senha md (44) com o olho dentro do campo, como no canvas.
 * O botão do olho tem rótulo "Mostrar senha" / "Ocultar senha" e área tocável de 44 × 44.
 */
export default function PasswordField({ toggleDisabled = false, style, ...props }: Props) {
  const { colors, space, control } = useMGTheme()
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const label = visible ? 'Ocultar senha' : 'Mostrar senha'
  return (
    <MGTextField
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!visible}
      // O olho ocupa 44 px à direita: o texto não passa por baixo dele.
      style={[{ paddingRight: control.touch + space[1] }, style]}
      trailing={(
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: toggleDisabled }}
          disabled={toggleDisabled}
          onPress={() => setVisible(current => !current)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={({ pressed }) => [
            styles.eye,
            {
              width: control.touch,
              height: control.touch,
              marginRight: -space[2],
              borderRadius: control.md.radius,
              backgroundColor: pressed && !toggleDisabled ? colors.surface.canvas : 'transparent',
              opacity: toggleDisabled ? 0.5 : 1,
            },
            focused && !toggleDisabled
              ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: -2 } as unknown as ViewStyle)
              : null,
          ]}
        >
          <MGIcon name={visible ? 'eye-off' : 'eye'} size={20} color={colors.action.link} />
        </Pressable>
      )}
    />
  )
}

const styles = StyleSheet.create({
  eye: {
    alignItems: 'center',
    justifyContent: 'center',
  },
})
