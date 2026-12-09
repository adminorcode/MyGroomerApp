import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import { MGCard, MGEmptyState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { adminSections } from '../../navigation/adminSections'
import type { AdminTabParamList } from '../../navigation/types'
import { useWideNavigation } from '../../navigation/wideNavigation'
import { useAuthStore } from '../../store/authStore'
import AdminMetrics from './AdminMetrics'

/**
 * Início do admin (061, AC-04). Atalhos derivados de `adminSections`: seção nova aparece sozinha.
 * O 068 monta as métricas do beta (`AdminMetrics`) acima dos atalhos.
 */
export default function AdminHomeScreen() {
    const { colors, space } = useMGTheme()
    const wide = useWideNavigation()
    const navigation = useNavigation<BottomTabNavigationProp<AdminTabParamList>>()
    const firstName = useAuthStore(state => state.user?.name?.trim().split(/\s+/)[0])
    const shortcuts = adminSections.filter(section => section.showOnHome !== false)
    // Web larga: duas colunas de largura igual, medidas pela grade (a última seção sozinha não estica).
    const [gridWidth, setGridWidth] = useState(0)
    const columnWidth = wide && gridWidth ? (gridWidth - space[3]) / 2 : undefined

    return (
        <MGScreen scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[6] }}>
            <View testID="admin-home" style={{ gap: space[1] }}>
                {firstName ? <MGText variant="bodySmall" color="secondary">{`Olá, ${firstName}`}</MGText> : null}
                <MGText variant="heading" accessibilityRole="header">Área de admin</MGText>
                <MGText variant="body" color="secondary">Acompanhe o beta e cuide de cadastros, atendimentos e contas.</MGText>
            </View>

            {/* 068: métricas do beta (componente próprio), acima dos atalhos. */}
            <AdminMetrics />

            <View style={{ gap: space[3] }}>
                <MGText variant="subheading" accessibilityRole="header">Seções</MGText>
                {shortcuts.length === 0 ? (
                    <MGCard testID="admin-home-empty">
                        <MGEmptyState
                            title="Nenhuma seção liberada ainda"
                            description="As seções da área de admin aparecem aqui assim que forem liberadas."
                        />
                    </MGCard>
                ) : (
                    <View role="list" aria-label="Atalhos das seções" onLayout={event => setGridWidth(event.nativeEvent.layout.width)} style={[styles.grid, { gap: space[3] }]}>
                        {shortcuts.map(section => (
                            <View key={section.key} role="listitem" style={columnWidth ? { width: columnWidth } : styles.gridItem}>
                                <MGCard
                                    testID={`${section.testID}-shortcut`}
                                    accessibilityLabel={`${section.label}. ${section.description}`}
                                    onPress={() => navigation.navigate(section.key as never)}
                                >
                                    <View style={[styles.row, { gap: space[3] }]}>
                                        <View style={[styles.icon, { backgroundColor: colors.surface.band, borderRadius: space[2] }]}>
                                            <MGIcon name={section.icon} size={20} color={colors.action.link} />
                                        </View>
                                        <View style={[styles.text, { gap: space[0.5] }]}>
                                            <MGText variant="title">{section.label}</MGText>
                                            <MGText variant="bodySmall" color="secondary">{section.description}</MGText>
                                        </View>
                                        <MGIcon name="chevron-right" size={20} color={colors.text.secondary} />
                                    </View>
                                </MGCard>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        </MGScreen>
    )
}

const styles = StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    gridItem: { width: '100%' },
    row: { flexDirection: 'row', alignItems: 'center' },
    icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1, minWidth: 0 },
})
