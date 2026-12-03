import { Pressable, Text, View, StyleSheet, PressableProps, StyleProp, ViewStyle } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, typography, space, radius } from '../../constants/theme'

type Props = PressableProps & {
    title: string
    subtitle?: string
    showChevron?: boolean
}

export default function ListCard({ title, subtitle, showChevron, ...props }: Props) {
    const { colors } = useMGTheme()
    return (
        <Pressable
            accessibilityRole="button"
            {...props}
            style={[
                styles.card, 
                { backgroundColor: colors.surface.default, borderColor: colors.border.subtle}, props.style as StyleProp<ViewStyle> || {}
            ]}
        >
            <View style={styles.content}>
                <Text style={[styles.name, { color: colors.text.primary }]}>{title}</Text>
                {subtitle && (
                    <Text style={[styles.desc, { color: colors.text.secondary }]} numberOfLines={2}>
                        {subtitle}
                    </Text>
                )}
            </View>
            {showChevron && (
                <ChevronRight size={20} color={colors.text.secondary} />
            )}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: space[3],
        borderRadius: radius.lg,
        borderWidth: 1,
        marginBottom: space[2],
    },
    content: {
        flex: 1,
    },
    name: {
        fontSize: typography.sizes.lg,
        fontFamily: fonts.semibold,
    },
    desc: {
        fontSize: typography.sizes.sm,
        fontFamily: fonts.regular,
        marginTop: space[1],
    },
})