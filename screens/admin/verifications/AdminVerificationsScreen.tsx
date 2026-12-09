import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGCard, MGEmptyState, MGIcon, MGScreen, MGSplitView, MGText } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { usePendingVerifications } from '../../../hooks/useAdminVerifications'
import type { AdminVerificationsStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import { VerificationDetailPane } from './AdminVerificationDetailScreen'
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
    const desktop = useDesktopLayout()
    const selected = useRoute<RouteProp<AdminVerificationsStackParamList, 'AdminVerifications'>>().params?.pedido
    const select = (requestId: string | undefined) => navigation.setParams({ pedido: requestId })
    const open = (requestId: string) => (desktop ? select(requestId) : navigation.navigate('AdminVerificationDetail', { requestId }))
    const nextId = items.find(item => item.id !== selected)?.id

    const header = (
        <View testID="admin-verifications" style={{ gap: space[1] }}>
            <MGText variant="heading" accessibilityRole="header">Cadastros</MGText>
            <MGText variant="body" color="secondary">Pedidos de validação em análise, do mais antigo para o mais novo.</MGText>
        </View>
    )
    const empty = (
        <MGCard testID="admin-verifications-empty">
            <MGEmptyState
                title="Nenhum cadastro em análise"
                description="Quando um profissional enviar o cadastro para validação, o pedido aparece aqui."
            />
        </MGCard>
    )
    const count = (
        <MGText variant="label" color="secondary" accessibilityLiveRegion="polite">
            {items.length === 1 ? '1 cadastro em análise' : `${items.length} cadastros em análise`}
        </MGText>
    )
    const list = (
        <View role="list" aria-label="Cadastros em análise" style={{ gap: space[3] }}>
            {items.map(item => (
                <View key={item.id} role="listitem">
                    <QueueItem item={item} selected={desktop && item.id === selected} onPress={() => open(item.id)} />
                </View>
            ))}
        </View>
    )

    // 071: no computador, a fila fica à esquerda e o pedido abre no painel ao lado, sem sair da fila.
    if (desktop) {
        return (
            <MGScreen
                width="wide"
                loading={queue.isLoading}
                error={queue.isError ? getErrorMessage(queue.error) : null}
                onRetry={() => { void queue.refetch() }}
                contentStyle={{ paddingTop: space[6], paddingBottom: space[5], gap: space[4] }}
            >
                {header}
                {items.length === 0 && !selected ? empty : (
                    <MGSplitView
                        testID="admin-verifications-split"
                        detailLabel="Pedido de validação"
                        onCloseDetail={() => select(undefined)}
                        detailKey={selected}
                        list={items.length === 0 ? empty : <View style={{ gap: space[3] }}>{count}{list}</View>}
                        detail={selected ? (
                            <VerificationDetailPane
                                requestId={selected}
                                onBack={() => select(undefined)}
                                onNext={nextId ? () => select(nextId) : undefined}
                            />
                        ) : null}
                        placeholder={
                            <MGEmptyState
                                title="Escolha um pedido na fila"
                                description="O cadastro, o documento, as fotos e a decisão aparecem aqui, sem sair da fila."
                            />
                        }
                    />
                )}
            </MGScreen>
        )
    }

    return (
        <MGScreen
            scrollable
            loading={queue.isLoading}
            error={queue.isError ? getErrorMessage(queue.error) : null}
            onRetry={() => { void queue.refetch() }}
            contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}
        >
            {header}
            {items.length === 0 ? empty : (
                <View style={{ gap: space[3] }}>
                    {count}
                    {list}
                </View>
            )}
        </MGScreen>
    )
}

function QueueItem({ item, onPress, selected }: { item: AdminVerificationItem; onPress: () => void; selected?: boolean }) {
    const { colors, space } = useMGTheme()
    const types = item.professional_types.length ? item.professional_types.join(' · ') : 'Tipo não informado'
    const submitted = formatSubmittedAt(item.submitted_at)
    const photos = photoCountLabel(item.gallery_photo_count)
    return (
        <MGCard
            testID={`verification-item-${item.id}`}
            accessibilityLabel={`${item.provider_name}. ${types}. Enviado em ${submitted}. ${photos}.${item.has_identity_document ? '' : ' Sem foto do documento.'} Abrir pedido`}
            onPress={onPress}
            selected={selected}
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
