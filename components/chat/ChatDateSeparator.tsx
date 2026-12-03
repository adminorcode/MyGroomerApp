import { StyleSheet, Text, View } from 'react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { radius, fonts, space, typography } from '../../constants/theme'

type Props = {
    label: string
}

export default function ChatDateSeparator({ label }: Props) {
    const { colors } = useMGTheme()
    return (
        <View style={styles.container}>
            {/* v1.1 (quadro T-Chat): pílula em state.disabledSurface, sem borda, texto em tinta. */}
            <View style={[styles.pill, { backgroundColor: colors.state.disabledSurface }]}>
                <Text style={[styles.label, { color: colors.text.primary }]}>{label}</Text>
            </View>
        </View>
    )
}

export function formatDateLabel(value?: string) {
    if (!value) return ''
    const date = new Date(value)
    if (isNaN(date.getTime())) return ''

    const now = new Date()
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86400000)

    if (dayDiff === 0) return 'Hoje'
    if (dayDiff === 1) return 'Ontem'
    if (dayDiff < 7) return date.toLocaleDateString('pt-BR', { weekday: 'long' })
    return date.toLocaleDateString('pt-BR', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        marginVertical: space[2],
    },
    pill: {
        paddingHorizontal: 10,
        paddingVertical: 2,
        borderRadius: radius.pill,
    },
    label: {
        fontSize: typography.sizes.xs,
        lineHeight: 16,
        fontFamily: fonts.semibold,
    },
})
