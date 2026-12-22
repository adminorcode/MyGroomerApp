import { useState } from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { isFocusVisible } from '../theme/focusVisible'
import { useMGTheme } from '../theme/useMGTheme'
import MGText from './MGText'

type Props = {
  label: string
  /** Consequência da chave, em uma frase. */
  description?: string
  on: boolean
  onChange: (on: boolean) => void
  testID?: string
}

/** Linha com rótulo e chave. A linha inteira é tocável. Ligada = `text.primary` (D-04: seleção nunca usa rosa). */
export default function MGSwitch({ label, description, on, onChange, testID }: Props) {
  const { colors, radius, space } = useMGTheme()
  const [focused, setFocused] = useState(false)
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => onChange(!on)}
      onFocus={(event) => setFocused(isFocusVisible(event))}
      onBlur={() => setFocused(false)}
      style={[
        { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[3], borderRadius: radius.md },
        focused
          ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle)
          : null,
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
        <MGText variant="label">{label}</MGText>
        {description ? <MGText variant="caption" color="secondary">{description}</MGText> : null}
      </View>
      <View style={{ width: 44, height: 24, borderRadius: radius.pill, backgroundColor: on ? colors.text.primary : colors.border.control, justifyContent: 'center' }}>
        <View style={{ width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.surface.default, marginLeft: on ? space[5] + space[0.5] : space[0.5] }} />
      </View>
    </Pressable>
  )
}
