import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGButton, MGCard, MGEmptyState, MGFilterBar, MGFilterBarItem, MGFilterChips, MGIcon, MGScreen, MGSplitView, MGText, MGTextField } from '../../../design-system/components'
import type { MGFilterChipOption } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useVerifications } from '../../../hooks/useAdminVerifications'
import type { AdminVerificationsStackParamList } from '../../../navigation/types'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
import { VerificationDetailPane } from './AdminVerificationDetailScreen'
import type { AdminVerificationItem, AdminVerificationStatus } from '../../../services/adminVerifications.service'
import { getErrorMessage } from '../../../utils/error'
import { formatSubmittedAt, photoCountLabel, STATUS_LABEL } from './verificationFormat'

const STATUS_OPTIONS: MGFilterChipOption<AdminVerificationStatus>[] = [
    { value: 'pending', label: 'Em análise' },
    { value: 'approved', label: 'Aprovados' },
    { value: 'changes_requested', label: 'Devolvidos' },
]

const COPY: Record<AdminVerificationStatus, { description: string, count: (n: number) => string, emptyTitle: string, emptyDescription: string, list: string }> = {
    pending: {
        description: 'Pedidos de validação em análise, do mais antigo para o mais novo.',
        count: n => (n === 1 ? '1 cadastro em análise' : `${n} cadastros em análise`),
        emptyTitle: 'Nenhum cadastro em análise',
        emptyDescription: 'Quando um profissional enviar o cadastro para validação, o pedido aparece aqui.',
        list: 'Cadastros em análise',
    },
    approved: {
        description: 'Cadastros aprovados, da decisão mais recente para a mais antiga.',
        count: n => (n === 1 ? '1 cadastro aprovado' : `${n} cadastros aprovados`),
        emptyTitle: 'Nenhum cadastro aprovado',
        emptyDescription: 'Os pedidos aprovados pela equipe ficam nesta lista.',
        list: 'Cadastros aprovados',
    },
    changes_requested: {
        description: 'Cadastros devolvidos para ajuste, da decisão mais recente para a mais antiga.',
        count: n => (n === 1 ? '1 cadastro devolvido' : `${n} cadastros devolvidos`),
        emptyTitle: 'Nenhum cadastro devolvido',
        emptyDescription: 'Os pedidos devolvidos com motivo ficam nesta lista.',
        list: 'Cadastros devolvidos',
    },
}

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/**
 * Ticket 062 (AC-04): pedidos de validação em análise, do mais antigo para o mais novo.
 * Cada item mostra nome, tipo de profissional, data do envio e quantas fotos de trabalhos
 * o profissional tem na galeria. Estados de carregando, vazio e erro com nova tentativa.
 * 072: busca por nome ou e-mail, situação (em análise, aprovados, devolvidos) e tipo de profissional.
 */
export default function AdminVerificationsScreen() {
    const { space } = useMGTheme()
    const wide = useWideNavigation()
    const navigation = useNavigation<StackNavigationProp<AdminVerificationsStackParamList, 'AdminVerifications'>>()
    const [status, setStatus] = useState<AdminVerificationStatus>('pending')
    const [search, setSearch] = useState('')
    const [type, setType] = useState<string | null>(null)
    const queue = useVerifications(status)
    const all = queue.data ?? []
    const term = normalize(search)
    const items = useMemo(() => all.filter(item =>
        (!term || normalize(item.provider_name).includes(term) || normalize(item.provider_email).includes(term))
        && (!type || item.professional_types.includes(type))), [all, term, type])
    const types = useMemo(() => [...new Set(all.flatMap(item => item.professional_types))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [all])
    const filtering = Boolean(term || type)
    const clearFilters = () => { setSearch(''); setType(null) }
    const copy = COPY[status]
    const desktop = useDesktopLayout()
    const selected = useRoute<RouteProp<AdminVerificationsStackParamList, 'AdminVerifications'>>().params?.pedido
    const select = (requestId: string | undefined) => navigation.setParams({ pedido: requestId })
    const open = (requestId: string) => (desktop ? select(requestId) : navigation.navigate('AdminVerificationDetail', { requestId }))
    const nextId = status === 'pending' ? items.find(item => item.id !== selected)?.id : undefined

    const header = (
        <View testID="admin-verifications" style={{ gap: space[1] }}>
            <MGText variant="heading" accessibilityRole="header">Cadastros</MGText>
            <MGText variant="body" color="secondary">{copy.description}</MGText>
        </View>
    )
    const filters = (
        <MGFilterBar
            label="Filtrar cadastros"
            testID="admin-verifications-filters"
            trailing={filtering ? <MGButton testID="admin-verifications-clear" label="Limpar filtros" variant="tertiary" size="sm" fullWidth={false} onPress={clearFilters} /> : undefined}
        >
            <MGFilterBarItem width="grow">
                <MGTextField
                    testID="admin-verifications-search"
                    label="Buscar por nome ou e-mail"
                    placeholder="Ex.: Ana ou ana@email.com"
                    icon="search"
                    value={search}
                    onChangeText={setSearch}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={120}
                    returnKeyType="search"
                    compact={desktop}
                />
            </MGFilterBarItem>
            <MGFilterBarItem width="grow">
                <MGFilterChips label="Situação" options={STATUS_OPTIONS} value={status} onChange={value => { setStatus(value); if (desktop) select(undefined) }} testIDPrefix="admin-verifications-status" />
            </MGFilterBarItem>
            {types.length > 1 ? (
                <MGFilterBarItem width="grow">
                    <MGFilterChips
                        label="Tipo de profissional"
                        options={[{ value: null, label: 'Todos', accessibilityLabel: 'Todos os tipos' }, ...types.map(name => ({ value: name, label: name }))]}
                        value={type}
                        onChange={setType}
                        testIDPrefix="admin-verifications-type"
                    />
                </MGFilterBarItem>
            ) : null}
        </MGFilterBar>
    )
    const empty = filtering && all.length > 0 ? (
        <MGCard testID="admin-verifications-no-results">
            <MGEmptyState title="Nenhum cadastro com estes filtros" description="Confira o nome ou o e-mail e o tipo de profissional." actionLabel="Limpar filtros" onAction={clearFilters} />
        </MGCard>
    ) : (
        <MGCard testID="admin-verifications-empty">
            <MGEmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        </MGCard>
    )
    const count = (
        <MGText testID="admin-verifications-count" variant="label" color="secondary" accessibilityLiveRegion="polite">
            {filtering ? `${items.length} de ${all.length} · ` : ''}{copy.count(filtering ? all.length : items.length)}
        </MGText>
    )
    const list = (
        <View role="list" aria-label={copy.list} style={{ gap: space[3] }}>
            {items.map(item => (
                <View key={item.id} role="listitem">
                    <QueueItem item={item} selected={desktop && item.id === selected} onPress={() => open(item.id)} />
                </View>
            ))}
        </View>
    )
    const results = items.length === 0 ? empty : <View style={{ gap: space[3] }}>{count}{list}</View>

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
                <MGSplitView
                    testID="admin-verifications-split"
                    detailLabel="Pedido de validação"
                    onCloseDetail={() => select(undefined)}
                    detailKey={selected}
                    list={<View style={{ gap: space[4] }}>{filters}{results}</View>}
                    detail={selected ? (
                        <VerificationDetailPane
                            requestId={selected}
                            onBack={() => select(undefined)}
                            onNext={nextId ? () => select(nextId) : undefined}
                        />
                    ) : null}
                    placeholder={
                        <MGEmptyState
                            title="Escolha um pedido na lista"
                            description="O cadastro, o documento, as fotos e a decisão aparecem aqui, sem sair da lista."
                        />
                    }
                />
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
            {filters}
            {results}
        </MGScreen>
    )
}

function QueueItem({ item, onPress, selected }: { item: AdminVerificationItem; onPress: () => void; selected?: boolean }) {
    const { colors, space } = useMGTheme()
    const types = item.professional_types.length ? item.professional_types.join(' · ') : 'Tipo não informado'
    const submitted = formatSubmittedAt(item.submitted_at)
    const photos = photoCountLabel(item.gallery_photo_count)
    const decided = item.status === 'pending' ? null : STATUS_LABEL[item.status]
    return (
        <MGCard
            testID={`verification-item-${item.id}`}
            accessibilityLabel={`${item.provider_name}. ${types}.${decided ? ` ${decided.label}.` : ''} Enviado em ${submitted}. ${photos}.${item.has_identity_document ? '' : ' Sem foto do documento.'} Abrir pedido`}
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
                    {decided ? (
                        <View style={[styles.meta, { gap: space[2], marginTop: space[1], alignItems: 'center' }]}>
                            <MGBadge tone={decided.tone} label={decided.label} />
                            {item.decided_at ? <MGText variant="caption" color="secondary">{`em ${formatSubmittedAt(item.decided_at)}`}</MGText> : null}
                        </View>
                    ) : null}
                    {item.has_identity_document || decided ? null : (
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
