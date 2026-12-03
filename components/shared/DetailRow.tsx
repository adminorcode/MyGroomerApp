import { StyleSheet, Text, View } from "react-native"
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, space, typography } from "../../constants/theme"


type DetailRowProps = {
    icon: React.ReactNode
    label: string
    value?: string | number
    isLast?: boolean
}

export function DetailRow({ icon, label, value, isLast }: DetailRowProps) {
    const { colors } = useMGTheme()
    return (
        <View style={[styles.detailRow, !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border.subtle }]}>
            <View style={styles.detailIcon}>{icon}</View>
            <View style={styles.detailContent}>
                <Text style={[styles.detailLabel, { color: colors.text.secondary }]}>{label}</Text>
                <Text style={[styles.detailValue, { color: colors.text.primary }]}>{value ?? '—'}</Text>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3],
    },
    detailIcon: {
        width: 24,
        alignItems: 'center',
    },
    detailContent: {
        flex: 1,
        gap: space[1],
    },
    detailLabel: {
        fontSize: typography.sizes.sm,
        fontFamily: fonts.regular,
    },
    detailValue: {
        fontSize: typography.sizes.md,
        fontFamily: fonts.medium,
    },
})