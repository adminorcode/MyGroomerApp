import { ReactNode } from 'react'
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'

/** `default`: branco com borda `border.subtle`. `band`: destaque em `surface.band`, sem borda. */
export type MGCardVariant = 'default' | 'band'

type Props = {
  children: ReactNode
  variant?: MGCardVariant
  padding?: number
  onPress?: () => void
  style?: ViewStyle
  accessibilityLabel?: string
  testID?: string
}

export default function MGCard({
  children,
  variant = 'default',
  padding,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: Props) {
  const { colors, space, radius, elevation } = useMGTheme()
  const pad = padding ?? space[4]

  const content = (
    <View
      testID={onPress ? undefined : testID}
      style={[
        styles.card,
        elevation.low,
        {
          backgroundColor: variant === 'band' ? colors.surface.band : colors.surface.default,
          borderRadius: radius.lg,
          padding: pad,
          borderWidth: variant === 'default' ? 1 : 0,
          borderColor: colors.border.subtle,
        },
        style,
      ]}
    >
      {children}
    </View>
  )

  if (!onPress) return content

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.92 }]}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {},
})
