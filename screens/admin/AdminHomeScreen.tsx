import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import { ActivityIndicator } from 'react-native'
import { MGBadge, MGCard, MGEmptyState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { adminSections } from '../../navigation/adminSections'
import type { AdminTabParamList } from '../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../navigation/wideNavigation'
import { usePendingVerifications } from '../../hooks/useAdminVerifications'
import { useAdminReports } from '../../hooks/useReports'
import { useAuthStore } from '../../store/authStore'
import AdminMetrics from './AdminMetrics'

/**
 * Início do admin (061, AC-04). Atalhos derivados de `adminSections`: seção nova aparece sozinha.
 * O 068 monta as métricas do beta (`AdminMetrics`) acima dos atalhos.
 */
export default function AdminHomeScreen() {
    const { colors, space } = useMGTheme()
    const wide = useWideNavigation()
    const desktop = useDesktopLayout()
    const navigation = useNavigation<BottomTabNavigationProp<AdminTabParamList>>()
    const firstName = useAuthStore(state => state.user?.name?.trim().split(/\s+/)[0])
    const shortcuts = adminSections.filter(section => section.showOnHome !== false)
    // Web larga: duas colunas de largura igual, medidas pela grade (a última seção sozinha não estica).
    const [gridWidth, setGridWidth] = useState(0)
    const columnWidth = wide && gridWidth ? (gridWidth - space[3]) / 2 : undefined

    return (
        <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[6] }}>
            <View testID="admin-home" style={{ gap: space[1] }}>
                {firstName ? <MGText variant="bodySmall" color="secondary">{`Olá, ${firstName}`}</MGText> : null}
                <MGText variant="heading" accessibilityRole="header">Área de admin</MGText>
                <MGText variant="body" color="secondary">Acompanhe o beta e cuide de cadastros, atendimentos e contas.</MGText>
            </View>

            {/* 071: o que pede ação da equipe vem antes dos números. */}
            <AttentionPanel onOpen={key => navigation.navigate(key as never)} />

            {/* 068: métricas do beta (componente próprio), acima dos atalhos. */}
            <AdminMetrics />

            {/* 071: no computador o menu lateral já leva às seções; os atalhos ficam só no celular. */}
            {desktop ? null : <View style={{ gap: space[3] }}>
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
            </View>}
        </MGScreen>
    )
}

type AttentionItem = {
    key: keyof AdminTabParamList
    testID: string
    icon: MGIconName
    label: string
    count: number | undefined
    loading: boolean
    failed: boolean
    detail: (count: number) => string
}

/** 071: filas que esperam a equipe (cadastros em análise e denúncias abertas), com contagem e acesso direto. */
function AttentionPanel({ onOpen }: { onOpen: (key: keyof AdminTabParamList) => void }) {
    const { colors, space } = useMGTheme()
    const desktop = useDesktopLayout()
    const verifications = usePendingVerifications()
    const reports = useAdminReports('open', 1)
    const items: AttentionItem[] = [
        {
            key: 'AdminVerificationsTab',
            testID: 'admin-attention-verifications',
            icon: 'badge-check',
            label: 'Cadastros em análise',
            count: verifications.data?.length,
            loading: verifications.isPending,
            failed: verifications.isError,
            detail: count => (count === 0 ? 'Nenhum pedido esperando decisão.' : 'Aprove ou devolva com motivo.'),
        },
        {
            key: 'AdminReportsTab',
            testID: 'admin-attention-reports',
            icon: 'circle-alert',
            label: 'Denúncias abertas',
            count: reports.data?.counts.open,
            loading: reports.isPending,
            failed: reports.isError,
            detail: count => (count === 0 ? 'Nenhuma denúncia esperando análise.' : 'Maus-tratos aparecem no topo da lista.'),
        },
    ]

    return (
        <View testID="admin-attention" role="region" aria-label="Pede sua atenção" style={{ gap: space[3] }}>
            <MGText variant="subheading" accessibilityRole="header">Pede sua atenção</MGText>
            <View role="list" aria-label="Filas da equipe" style={desktop ? [styles.grid, { gap: space[3] }] : { gap: space[3] }}>
                {items.map(item => {
                    const pending = Boolean(item.count)
                    const value = item.loading ? 'carregando' : item.failed ? 'indisponível' : String(item.count ?? 0)
                    return (
                        <View key={item.key} role="listitem" style={desktop ? styles.attentionItem : undefined}>
                            <MGCard
                                testID={item.testID}
                                accessibilityLabel={`${item.label}: ${value}. Abrir`}
                                onPress={() => onOpen(item.key)}
                            >
                                <View style={[styles.row, { gap: space[3] }]}>
                                    <View style={[styles.icon, { backgroundColor: pending ? colors.feedback.warningSurface : colors.surface.band, borderRadius: space[2] }]}>
                                        <MGIcon name={item.icon} size={20} color={pending ? colors.feedback.warning : colors.action.link} />
                                    </View>
                                    <View style={[styles.text, { gap: space[0.5] }]}>
                                        <View style={[styles.row, { gap: space[2], flexWrap: 'wrap' }]}>
                                            <MGText variant="title">{item.label}</MGText>
                                            {item.loading ? <ActivityIndicator size="small" color={colors.action.primary} />
                                                : item.failed ? <MGBadge label="Indisponível" tone="neutral" />
                                                : <View testID={`${item.testID}-count`}><MGBadge label={String(item.count ?? 0)} tone={pending ? 'warning' : 'neutral'} /></View>}
                                        </View>
                                        <MGText variant="bodySmall" color="secondary">
                                            {item.failed ? 'Não deu para carregar agora. Abra a seção para tentar de novo.' : item.detail(item.count ?? 0)}
                                        </MGText>
                                    </View>
                                    <MGIcon name="chevron-right" size={20} color={colors.text.secondary} />
                                </View>
                            </MGCard>
                        </View>
                    )
                })}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    attentionItem: { flexGrow: 1, flexBasis: 320, minWidth: 0 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    gridItem: { width: '100%' },
    row: { flexDirection: 'row', alignItems: 'center' },
    icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1, minWidth: 0 },
})
