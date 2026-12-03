import { StyleSheet, View, ViewStyle } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  space?: number
  color?: string
  style?: ViewStyle
}

export default function MGDivider({ space: gap, color, style }: Props) {
  const { colors, space } = useMGTheme()
  const vertical = gap ?? space[4]

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          height: StyleSheet.hairlineWidth,
          backgroundColor: color ?? colors.border.subtle,
          marginVertical: vertical,
        },
        style,
      ]}
    />
  )
}
