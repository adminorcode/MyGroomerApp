import { StyleSheet, Text, View } from 'react-native'
import { fonts, typography } from '../../constants/theme'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

export default function AuthDivider() {
    const { colors } = useMGTheme()

    return (
        <View style={styles.container}>
            <View style={[styles.line, { backgroundColor: colors.border.subtle }]} />
            <Text style={[styles.label, { color: colors.text.secondary }]}>ou</Text>
            <View style={[styles.line, { backgroundColor: colors.border.subtle }]} />
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    line: {
        flex: 1,
        height: 1,
    },
    label: {
        fontSize: typography.sizes.sm,
        fontFamily: fonts.regular,
        textTransform: 'lowercase',
    },
})
