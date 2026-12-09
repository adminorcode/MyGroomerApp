import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGCard, MGEmptyState, MGIcon, MGScreen, MGText } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { usePendingVerifications } from '../../../hooks/useAdminVerifications'
import type { AdminVerificationsStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import type { AdminVerificationItem } from '../../../services/adminVerifications.service'
import { getErrorMessage } from '../../../utils/error'
import { formatSubmittedAt, photoCountLabel } from './verificationFormat'

/**
 * Ticket 062 (AC-04): pedidos de validação em análise, do mais antigo para o mais novo.
 * Cada item mostra nome, tipo de profissional, data do envio e quantas fotos de trabalhos
 * o profissional tem na galeria. Estados de carregando, vazio e erro com nova tentativa.
 */
export default function AdminVerificationsScreen() {
    const { space } = useMGTheme()
    const wide = useWideNavigation()
    const navigation = useNavigation<StackNavigationProp<AdminVerificationsStackParamList, 'AdminVerifications'>>()
    const queue = usePendingVerifications()
    const items = queue.data ?? []

    return (
        <MGScreen
            scrollable
            loading={queue.isLoading}
            error={queue.isError ? getErrorMessage(queue.error) : null}
            onRetry={() => { void queue.refetch() }}
            contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}
        >
            <View testID="admin-verifications" style={{ gap: space[1] }}>
                <MGText variant="heading" accessibilityRole="header">Cadastros</MGText>
                <MGText variant="body" color="secondary">Pedidos de validação em análise, do mais antigo para o mais novo.</MGText>
            </View>
            {items.length === 0 ? (
                <MGCard testID="admin-verifications-empty">
                    <MGEmptyState
                        title="Nenhum cadastro em análise"
                        description="Quando um profissional enviar o cadastro para validação, o pedido aparece aqui."
                    />
                </MGCard>
            ) : (
                <View style={{ gap: space[3] }}>
                    <MGText variant="label" color="secondary" accessibilityLiveRegion="polite">
                        {items.length === 1 ? '1 cadastro em análise' : `${items.length} cadastros em análise`}
                    </MGText>
                    <View role="list" aria-label="Cadastros em análise" style={{ gap: space[3] }}>
                        {items.map(item => (
                            <View key={item.id} role="listitem">
                                <QueueItem item={item} onPress={() => navigation.navigate('AdminVerificationDetail', { requestId: item.id })} />
                            </View>
                        ))}
                    </View>
                </View>
            )}
        </MGScreen>
    )
}

function QueueItem({ item, onPress }: { item: AdminVerificationItem; onPress: () => void }) {
    const { colors, space } = useMGTheme()
    const types = item.professional_types.length ? item.professional_types.join(' · ') : 'Tipo não informado'
    const submitted = formatSubmittedAt(item.submitted_at)
    const photos = photoCountLabel(item.gallery_photo_count)
    return (
        <MGCard
            testID={`verification-item-${item.id}`}
            accessibilityLabel={`${item.provider_name}. ${types}. Enviado em ${submitted}. ${photos}.${item.has_identity_document ? '' : ' Sem foto do documento.'} Abrir pedido`}
            onPress={onPress}
        >
            <View style={[styles.row, { gap: space[3] }]}>
                <View style={[styles.text, { gap: space[1] }]}>
                    <MGText variant="title">{item.provider_name}</MGText>
                    <MGText variant="bodySmall" color="secondary">{types}</MGText>
                    <View style={[styles.meta, { columnGap: space[4], rowGap: space[1] }]}>
                        <View style={[styles.row, { gap: space[1] }]}>
                            <MGIcon name="clock" size={16} color={colors.text.secondary} />
                            <MGText variant="caption" color="secondary">{`Enviado em ${submitted}`}</MGText>
                        </View>
                        <View style={[styles.row, { gap: space[1] }]}>
                            <MGIcon name="image" size={16} color={colors.text.secondary} />
                            <MGText variant="caption" color="secondary">{photos}</MGText>
                        </View>
                    </View>
                    {item.has_identity_document ? null : (
                        <View style={{ alignSelf: 'flex-start', marginTop: space[1] }}>
                            <MGBadge tone="warning" label="Sem foto do documento" />
                        </View>
                    )}
                </View>
                <MGIcon name="chevron-right" size={20} color={colors.text.secondary} />
            </View>
        </MGCard>
    )
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    text: { flex: 1, minWidth: 0 },
    meta: { flexDirection: 'row', flexWrap: 'wrap' },
})
