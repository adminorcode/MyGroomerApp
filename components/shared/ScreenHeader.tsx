import { View, Text, Pressable, StyleSheet } from 'react-native'
import { ChevronLeft } from 'lucide-react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, space } from '../../constants/theme'
import { textStyles } from '../../design-system/tokens'

type Props = {
  title: string
  description?: string
  showBackButton?: boolean
  onBack?: () => void
}

export default function ScreenHeader({ title, description, showBackButton, onBack }: Props) {
  const { colors } = useMGTheme()
  return (
    <View style={styles.container}>
      {showBackButton && (
        <Pressable onPress={onBack} hitSlop={space[2]} style={({ pressed }) => ({ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })} accessibilityRole="button" accessibilityLabel="Voltar">
          <ChevronLeft size={24} color={colors.text.primary} />
        </Pressable>
      )}
      <View style={styles.titleContainer}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text.primary }]}>{title}</Text>
        {description && (
            <Text style={[styles.description, { color: colors.text.secondary }]}>
            {description}
            </Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginVertical: space[5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  titleContainer: {
    flex: 1,
  },
  // v1.1 (plano 056): título em `heading` (Nunito 800 24/32) e descrição em `bodySmall`.
  title: {
    fontSize: textStyles.heading.fontSize,
    lineHeight: textStyles.heading.lineHeight,
    fontFamily: fonts.display,
  },
  description: {
    fontSize: textStyles.bodySmall.fontSize,
    lineHeight: textStyles.bodySmall.lineHeight,
    fontFamily: fonts.regular,
  },
})
