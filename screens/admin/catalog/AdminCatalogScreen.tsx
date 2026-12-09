import { useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MGBadge, MGButton, MGCard, MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import {
    CatalogError,
    CatalogInput,
    CatalogItem,
    CatalogKind,
    createCatalogItem,
    deleteCatalogItem,
    listCatalog,
    readCatalogError,
    updateCatalogItem,
} from '../../../services/adminCatalog.service'
import CatalogConfirmDialog from './CatalogConfirmDialog'
import CatalogItemSheet from './CatalogItemSheet'
import { CatalogCopy, catalogCopy, deactivateExplanation, doneMessage } from './catalogCopy'

const KINDS: CatalogKind[] = ['types', 'categories', 'services']
const TOGGLE_MIN_WIDTH = 104
const catalogKey = (kind: CatalogKind) => ['admin-catalog', kind] as const

type Notice = { tone: 'success' | 'error', text: string }
type SheetState = { kind: CatalogKind, item: CatalogItem | null }
type DialogState = { kind: CatalogKind, item: CatalogItem, mode: 'deactivate' | 'delete' | 'inUse', reason?: string }

/**
 * Seção Catálogo da área de admin (épico 060, ticket 063).
 * Três listas — tipos de profissional, categorias e serviços — com ativos e inativos (AC-01);
 * criar e renomear (AC-02); ativar e desativar com confirmação (AC-03); excluir só sem uso (AC-04).
 */
export default function AdminCatalogScreen() {
    const { space } = useMGTheme()
    const wide = useWideNavigation()
    // 071: em telas largas as três listas ficam lado a lado, com linhas compactas.
    const columns = useWindowDimensions().width >= 1360
    const queryClient = useQueryClient()
    const queries = {
        types: useQuery({ queryKey: catalogKey('types'), queryFn: () => listCatalog('types'), retry: false }),
        categories: useQuery({ queryKey: catalogKey('categories'), queryFn: () => listCatalog('categories'), retry: false }),
        services: useQuery({ queryKey: catalogKey('services'), queryFn: () => listCatalog('services'), retry: false }),
    }

    const [notices, setNotices] = useState<Partial<Record<CatalogKind, Notice>>>({})
    const [sheet, setSheet] = useState<SheetState | null>(null)
    const [sheetError, setSheetError] = useState<CatalogError | null>(null)
    const [saving, setSaving] = useState(false)
    const [dialog, setDialog] = useState<DialogState | null>(null)
    const [dialogError, setDialogError] = useState<string | undefined>()
    const [dialogBusy, setDialogBusy] = useState(false)
    const [rowBusy, setRowBusy] = useState<string | null>(null)

    const notify = (kind: CatalogKind, notice: Notice | undefined) => setNotices(current => ({ ...current, [kind]: notice }))
    // Categoria muda o nome mostrado nos serviços; atualiza tudo do catálogo.
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-catalog'] })

    const openSheet = (kind: CatalogKind, item: CatalogItem | null) => {
        setSheetError(null)
        notify(kind, undefined)
        setSheet({ kind, item })
    }

    const save = async (input: CatalogInput) => {
        if (!sheet) return
        const { kind, item } = sheet
        const copy = catalogCopy[kind]
        setSaving(true)
        setSheetError(null)
        try {
            if (item) await updateCatalogItem(kind, item.id, input)
            else await createCatalogItem(kind, input)
            await refresh()
            setSheet(null)
            notify(kind, { tone: 'success', text: doneMessage(copy, item ? 'salv' : 'criad') })
        } catch (error) {
            setSheetError(readCatalogError(error))
        } finally {
            setSaving(false)
        }
    }

    const setActive = async (kind: CatalogKind, item: CatalogItem, active: boolean) => {
        const copy = catalogCopy[kind]
        await updateCatalogItem(kind, item.id, { is_active: active })
        await refresh()
        notify(kind, { tone: 'success', text: doneMessage(copy, active ? 'ativad' : 'desativad') })
    }

    const activate = async (kind: CatalogKind, item: CatalogItem) => {
        setRowBusy(item.id)
        notify(kind, undefined)
        try {
            await setActive(kind, item, true)
        } catch (error) {
            notify(kind, { tone: 'error', text: readCatalogError(error).message })
        } finally {
            setRowBusy(null)
        }
    }

    const openDialog = (state: DialogState) => {
        setDialogError(undefined)
        notify(state.kind, undefined)
        setDialog(state)
    }

    const closeDialog = () => {
        if (dialogBusy) return
        setDialog(null)
    }

    const confirmDeactivate = async () => {
        if (!dialog) return
        setDialogBusy(true)
        setDialogError(undefined)
        try {
            await setActive(dialog.kind, dialog.item, false)
            setDialog(null)
        } catch (error) {
            setDialogError(readCatalogError(error).message)
        } finally {
            setDialogBusy(false)
        }
    }

    const confirmDelete = async () => {
        if (!dialog) return
        const { kind, item } = dialog
        const copy = catalogCopy[kind]
        setDialogBusy(true)
        setDialogError(undefined)
        try {
            await deleteCatalogItem(kind, item.id)
            await refresh()
            setDialog(null)
            notify(kind, { tone: 'success', text: doneMessage(copy, 'excluíd') })
        } catch (error) {
            const reason = readCatalogError(error)
            // AC-04: em uso, mostra o motivo da API e oferece desativar.
            if (reason.status === 409) setDialog({ kind, item, mode: 'inUse', reason: reason.message })
            else setDialogError(reason.message)
        } finally {
            setDialogBusy(false)
        }
    }

    // Folha e confirmação mantêm o último conteúdo enquanto a animação de saída roda (sem piscar outro título).
    const lastSheet = useRef<SheetState | null>(null)
    const lastDialog = useRef<DialogState | null>(null)
    if (sheet) lastSheet.current = sheet
    if (dialog) lastDialog.current = dialog
    const shownSheet = sheet ?? lastSheet.current
    const shownDialog = dialog ?? lastDialog.current

    const dialogContent = (() => {
        if (!shownDialog) return null
        const copy = catalogCopy[shownDialog.kind]
        const name = `“${shownDialog.item.name}”`
        if (shownDialog.mode === 'deactivate') {
            return {
                title: `Desativar ${name}?`,
                message: deactivateExplanation(copy),
                action: { label: 'Desativar', variant: 'primary' as const, onPress: confirmDeactivate },
            }
        }
        if (shownDialog.mode === 'delete') {
            return {
                title: `Excluir ${name}?`,
                message: `Essa ação não pode ser desfeita. Só dá para excluir ${copy.feminine ? 'uma categoria' : `um ${copy.noun}`} que ainda não foi ${copy.feminine ? 'usada' : 'usado'}.`,
                action: { label: 'Excluir', variant: 'destructive' as const, onPress: confirmDelete },
            }
        }
        // Em uso: o motivo vem da API; desativar é a saída quando o item ainda está ativo.
        return shownDialog.item.is_active
            ? {
                title: `Não dá para excluir ${name}`,
                message: `Você pode desativar. ${deactivateExplanation(copy)}`,
                action: { label: 'Desativar', variant: 'primary' as const, onPress: confirmDeactivate },
            }
            : {
                title: `Não dá para excluir ${name}`,
                message: `${copy.withArticle} já está ${copy.feminine ? 'inativa' : 'inativo'} e não aparece para tutores e profissionais.`,
                action: undefined,
            }
    })()

    return (
        <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: columns ? space[6] : space[8] }}>
            <View testID="admin-catalog" style={{ gap: space[1] }}>
                <MGText variant="heading" accessibilityRole="header">Catálogo</MGText>
                <MGText variant="body" color="secondary">
                    Tipos de profissional, categorias e serviços que tutores e profissionais veem no app.
                </MGText>
            </View>

            <View style={columns ? [styles.columns, { gap: space[5] }] : { gap: space[8] }}>
            {KINDS.map(kind => (
                <View key={kind} style={columns ? styles.column : undefined}>
                <CatalogSection
                    copy={catalogCopy[kind]}
                    wide={wide}
                    compact={columns}
                    items={queries[kind].data}
                    loading={queries[kind].isLoading}
                    failed={queries[kind].isError}
                    onRetry={() => queries[kind].refetch()}
                    notice={notices[kind]}
                    busyId={rowBusy}
                    onCreate={() => openSheet(kind, null)}
                    onEdit={item => openSheet(kind, item)}
                    onActivate={item => activate(kind, item)}
                    onDeactivate={item => openDialog({ kind, item, mode: 'deactivate' })}
                    onDelete={item => openDialog({ kind, item, mode: 'delete' })}
                />
                </View>
            ))}
            </View>

            <CatalogItemSheet
                copy={catalogCopy[shownSheet?.kind ?? 'types']}
                visible={sheet !== null}
                item={shownSheet?.item}
                categories={queries.categories.data}
                submitting={saving}
                error={sheetError}
                onClose={() => {
                    if (!saving) setSheet(null)
                }}
                onSubmit={save}
            />

            <CatalogConfirmDialog
                visible={dialog !== null}
                title={dialogContent?.title ?? ''}
                message={dialogContent?.message ?? ''}
                reason={shownDialog?.mode === 'inUse' ? shownDialog.reason : undefined}
                error={dialogError}
                action={dialogContent?.action}
                cancelLabel={shownDialog?.mode === 'inUse' && !dialogContent?.action ? 'Fechar' : 'Cancelar'}
                busy={dialogBusy}
                onClose={closeDialog}
            />
        </MGScreen>
    )
}

type SectionProps = {
    copy: CatalogCopy
    wide: boolean
    compact?: boolean
    items?: CatalogItem[]
    loading: boolean
    failed: boolean
    onRetry: () => void
    notice?: Notice
    busyId: string | null
    onCreate: () => void
    onEdit: (item: CatalogItem) => void
    onActivate: (item: CatalogItem) => void
    onDeactivate: (item: CatalogItem) => void
    onDelete: (item: CatalogItem) => void
}

function CatalogSection({ copy, wide, compact = false, items, loading, failed, onRetry, notice, busyId, onCreate, onEdit, onActivate, onDeactivate, onDelete }: SectionProps) {
    const { colors, space, radius } = useMGTheme()
    const active = items?.filter(item => item.is_active).length ?? 0
    const inactive = (items?.length ?? 0) - active
    const headingId = `${copy.testID}-heading`

    return (
        <View testID={copy.testID} style={{ gap: space[3] }}>
            <View style={[styles.header, { gap: space[3] }]}>
                <View style={[styles.headerText, { gap: space[0.5] }]}>
                    <MGText variant="subheading" accessibilityRole="header" nativeID={headingId}>{copy.title}</MGText>
                    {items && items.length > 0 ? (
                        <MGText variant="bodySmall" color="secondary" testID={`${copy.testID}-count`}>
                            {`${active} ${active === 1 ? (copy.feminine ? 'ativa' : 'ativo') : (copy.feminine ? 'ativas' : 'ativos')} · ${inactive} ${inactive === 1 ? (copy.feminine ? 'inativa' : 'inativo') : (copy.feminine ? 'inativas' : 'inativos')}`}
                        </MGText>
                    ) : null}
                </View>
                <MGButton
                    testID={`${copy.testID}-new`}
                    label={copy.newLabel}
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    disabled={loading || failed}
                    iconLeft={<MGIcon name="plus" size={16} color={loading || failed ? colors.state.disabledText : colors.action.link} />}
                    onPress={onCreate}
                />
            </View>

            {notice ? (
                <View
                    testID={`${copy.testID}-notice`}
                    role={notice.tone === 'error' ? 'alert' : 'status'}
                    aria-live="polite"
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: space[2],
                        padding: space[3],
                        borderRadius: radius.md,
                        backgroundColor: notice.tone === 'error' ? colors.feedback.errorSurface : colors.feedback.successSurface,
                    }}
                >
                    <MGIcon name={notice.tone === 'error' ? 'circle-alert' : 'check'} size={18} color={notice.tone === 'error' ? colors.feedback.error : colors.feedback.success} />
                    <MGText variant="bodySmall" style={{ flex: 1, color: colors.text.primary }}>{notice.text}</MGText>
                </View>
            ) : null}

            {loading ? (
                <MGCard testID={`${copy.testID}-loading`}>
                    <View role="progressbar" aria-label={copy.loading} style={[styles.loading, { gap: space[3] }]}>
                        <ActivityIndicator color={colors.action.primary} />
                        <MGText variant="bodySmall" color="secondary">{copy.loading}</MGText>
                    </View>
                </MGCard>
            ) : failed ? (
                <MGCard testID={`${copy.testID}-error`}>
                    <MGErrorState message={copy.loadError} onRetry={onRetry} />
                </MGCard>
            ) : !items || items.length === 0 ? (
                <MGCard testID={`${copy.testID}-empty`}>
                    <MGEmptyState title={copy.emptyTitle} description={copy.emptyDescription} actionLabel={copy.newLabel} onAction={onCreate} />
                </MGCard>
            ) : (
                <View role="list" aria-labelledby={headingId} style={{ gap: space[2] }}>
                    {items.map(item => (
                        <CatalogRow
                            key={item.id}
                            copy={copy}
                            item={item}
                            wide={wide}
                            compact={compact}
                            busy={busyId === item.id}
                            onEdit={() => onEdit(item)}
                            onToggle={() => (item.is_active ? onDeactivate(item) : onActivate(item))}
                            onDelete={() => onDelete(item)}
                        />
                    ))}
                </View>
            )}
        </View>
    )
}

type RowProps = {
    copy: CatalogCopy
    item: CatalogItem
    wide: boolean
    compact?: boolean
    busy: boolean
    onEdit: () => void
    onToggle: () => void
    onDelete: () => void
}

function CatalogRow({ copy, item, wide, compact = false, busy, onEdit, onToggle, onDelete }: RowProps) {
    const { colors, space } = useMGTheme()
    const status = item.is_active ? (copy.feminine ? 'Ativa' : 'Ativo') : (copy.feminine ? 'Inativa' : 'Inativo')
    const category = copy.kind === 'services' ? (item.category_name ? `Categoria: ${item.category_name}` : 'Sem categoria') : null
    const actions = (
        <View style={[styles.actions, { gap: space[2] }]}>
            <MGButton
                label="Editar"
                accessibilityLabel={`Editar ${item.name}`}
                variant="tertiary"
                size="sm"
                iconOnly={compact}
                fullWidth={false}
                disabled={busy}
                iconLeft={<MGIcon name="pencil" size={16} color={busy ? colors.state.disabledText : colors.action.link} />}
                onPress={onEdit}
                // Empilhado: o ícone do botão sem contorno alinha com o nome do item.
                style={wide ? undefined : { marginLeft: -space[3] }}
            />
            <MGButton
                label={item.is_active ? 'Desativar' : 'Ativar'}
                accessibilityLabel={`${item.is_active ? 'Desativar' : 'Ativar'} ${item.name}`}
                variant="secondary"
                size="sm"
                fullWidth={false}
                // Sem `loading`: o MGButton desabilitado durante o pedido perde o foco sem blur no Chrome
                // (anel preso e foco do teclado perdido). O pedido em curso aparece no indicador e em aria-busy.
                aria-busy={busy}
                iconLeft={busy ? <ActivityIndicator size="small" color={colors.action.link} /> : undefined}
                onPress={busy ? undefined : onToggle}
                // Largura fixa: "Ativar" e "Desativar" mantêm a coluna de ações alinhada entre as linhas.
                style={{ minWidth: TOGGLE_MIN_WIDTH }}
            />
            <MGButton
                label="Excluir"
                accessibilityLabel={`Excluir ${item.name}`}
                variant="tertiary"
                size="sm"
                iconOnly
                fullWidth={false}
                disabled={busy}
                iconLeft={<MGIcon name="trash-2" size={18} color={busy ? colors.state.disabledText : colors.feedback.error} />}
                onPress={onDelete}
            />
        </View>
    )

    return (
        <View role="listitem" testID={`${copy.testID}-row-${item.id}`} aria-label={`${item.name}, ${status.toLowerCase()}`}>
            <MGCard padding={compact ? space[3] : space[4]}>
                {compact ? (
                    // 071: coluna estreita — nome e categoria inteiros em cima; situação e ações embaixo.
                    <View style={{ gap: space[1] }}>
                        <MGText variant="title">{item.name}</MGText>
                        {category ? <MGText variant="bodySmall" color="secondary">{category}</MGText> : null}
                        <View style={[styles.rowWide, { gap: space[2] }]}>
                            <View style={styles.rowText}>
                                <MGBadge label={status} tone={item.is_active ? 'success' : 'neutral'} />
                            </View>
                            {actions}
                        </View>
                    </View>
                ) : (
                <View style={[wide ? styles.rowWide : null, { gap: space[3] }]}>
                    <View style={[styles.rowText, { gap: space[1] }]}>
                        <View style={[styles.nameLine, { gap: space[2] }]}>
                            <MGText variant="title" style={styles.name}>{item.name}</MGText>
                            <MGBadge label={status} tone={item.is_active ? 'success' : 'neutral'} />
                        </View>
                        {category ? <MGText variant="bodySmall" color="secondary">{category}</MGText> : null}
                    </View>
                    {actions}
                </View>
                )}
            </MGCard>
        </View>
    )
}

const styles = StyleSheet.create({
    columns: { flexDirection: 'row', alignItems: 'flex-start' },
    column: { flex: 1, minWidth: 0 },
    // Botão "Novo" sempre à direita; o título quebra linha se faltar espaço (320 px).
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    headerText: { flex: 1, minWidth: 0 },
    loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    rowWide: { flexDirection: 'row', alignItems: 'center' },
    rowText: { flex: 1, minWidth: 0 },
    nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    name: { flexShrink: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
})
