import { View, Text, Pressable, StyleSheet } from 'react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { radius, fonts, typography, space } from '../../constants/theme'
import { palette, textStyles, textVariants } from '../../design-system/tokens'

type Props = {
    title: string
    onPress?: () => void
    actionLabel?: string
    /** Rótulo em caixa-alta, em tinta secundária, sobre o canvas. */
    variant?: 'default' | 'eyebrow'
}
export default function SectionHeader({ title, onPress, actionLabel, variant = 'default' }: Props) {
    const { colors } = useMGTheme()
    const eyebrow = variant === 'eyebrow'
  return (
    <View style={styles.container}>
      <Text
        accessibilityRole="header"
        style={[
            eyebrow ? styles.eyebrow : styles.title,
            { color: eyebrow ? palette.text.secondary : colors.text.primary },
        ]}
      >
        {title}
      </Text>
      {actionLabel && onPress  && <Pressable onPress={onPress}>
        <Text style={[styles.buttonText, { color: colors.action.link }]}>{actionLabel}</Text>
      </Pressable>}
    </View>
  )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: space[2],
    },
    title: {
        fontSize: typography.sizes.lg,
        fontFamily: fonts.semibold,
    },
    eyebrow: {
        fontSize: textStyles.caption.fontSize,
        lineHeight: textStyles.caption.lineHeight,
        fontFamily: fonts.semibold,
        letterSpacing: textVariants.captionCaps.letterSpacing,
        textTransform: 'uppercase',
    },
    buttonText: {
        fontSize: typography.sizes.sm,
        fontFamily: fonts.regular,
    },
})
