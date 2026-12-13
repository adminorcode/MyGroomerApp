import { useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, ViewStyle } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MGBadge, MGButton, MGCard, MGDataTable, MGEmptyState, MGErrorState, MGFilterBar, MGFilterBarItem, MGFilterChips, MGIcon, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import type { MGDataTableColumn, MGFilterChipOption } from '../../../design-system/components'
import { isFocusVisible } from '../../../design-system/theme/focusVisible'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useDesktopLayout, useWideNavigation } from '../../../navigation/wideNavigation'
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
type Situation = 'active' | 'inactive' | null
/** Filtro de categoria dos serviços: id, "sem categoria" ou todas. */
const NO_CATEGORY = '__none__'
const TAB_LABEL: Record<CatalogKind, string> = { types: 'Tipos de profissional', categories: 'Categorias', services: 'Serviços' }
// Celular: as três abas cabem numa linha (320 px).
const TAB_SHORT: Record<CatalogKind, string> = { types: 'Tipos', categories: 'Categorias', services: 'Serviços' }
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
type SheetState = { kind: CatalogKind, item: CatalogItem | null }
type DialogState = { kind: CatalogKind, item: CatalogItem, mode: 'deactivate' | 'delete' | 'inUse', reason?: string }

/**
 * Seção Catálogo da área de admin (épico 060, ticket 063).
 * Três listas — tipos de profissional, categorias e serviços — com ativos e inativos (AC-01);
 * criar e renomear (AC-02); ativar e desativar com confirmação (AC-03); excluir só sem uso (AC-04).
 */
export default function AdminCatalogScreen() {
    const { colors, space } = useMGTheme()
    const wide = useWideNavigation()
    const desktop = useDesktopLayout()
    // 072: uma lista por vez (abas), com busca e filtros, como as outras telas do painel.
    const [tab, setTab] = useState<CatalogKind>('types')
    const [search, setSearch] = useState('')
    const [situation, setSituation] = useState<Situation>(null)
    const [category, setCategory] = useState<string | null>(null)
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

    const query = queries[tab]
    const copy = catalogCopy[tab]
    const items = query.data
    const term = normalize(search)
    const filtered = useMemo(() => (items ?? []).filter(item => {
        if (term && !normalize(item.name).includes(term) && !(tab === 'services' && item.category_name && normalize(item.category_name).includes(term))) return false
        if (situation === 'active' && !item.is_active) return false
        if (situation === 'inactive' && item.is_active) return false
        if (tab === 'services' && category) {
            if (category === NO_CATEGORY ? item.category_id : item.category_id !== category) return false
        }
        return true
    }), [items, term, situation, category, tab])
    const filtering = Boolean(term || situation || (tab === 'services' && category))
    const clearFilters = () => { setSearch(''); setSituation(null); setCategory(null) }
    const categoryOptions: MGFilterChipOption<string | null>[] = [
        { value: null, label: 'Todas', accessibilityLabel: 'Todas as categorias' },
        ...(queries.categories.data ?? []).map(item => ({ value: item.id, label: item.name })),
        { value: NO_CATEGORY, label: 'Sem categoria' },
    ]
    const situationOptions: MGFilterChipOption<Situation>[] = [
        { value: null, label: copy.feminine ? 'Todas' : 'Todos', accessibilityLabel: 'Todas as situações' },
        { value: 'active', label: copy.feminine ? 'Ativas' : 'Ativos' },
        { value: 'inactive', label: copy.feminine ? 'Inativas' : 'Inativos' },
    ]
    const handlers = {
        onEdit: (item: CatalogItem) => openSheet(tab, item),
        onToggle: (item: CatalogItem) => (item.is_active ? openDialog({ kind: tab, item, mode: 'deactivate' }) : activate(tab, item)),
        onDelete: (item: CatalogItem) => openDialog({ kind: tab, item, mode: 'delete' }),
    }
    const notice = notices[tab]
    const headingId = `${copy.testID}-heading`

    return (
        <MGScreen width="wide" scrollable contentStyle={{ paddingTop: wide ? space[6] : space[5], gap: space[5] }}>
            <View style={[desktop ? styles.pageHeader : null, { gap: space[3] }]}>
                <View testID="admin-catalog" style={[styles.flex, { gap: space[1] }]}>
                    <MGText variant="heading" accessibilityRole="header">Catálogo</MGText>
                    <MGText variant="body" color="secondary">
                        Tipos de profissional, categorias e serviços que tutores e profissionais veem no app.
                    </MGText>
                </View>
            </View>

            <CatalogTabs
                short={!desktop}
                active={tab}
                counts={{ types: queries.types.data?.length, categories: queries.categories.data?.length, services: queries.services.data?.length }}
                onChange={kind => { setTab(kind); setCategory(null) }}
            />

            <View testID={copy.testID} role="tabpanel" aria-labelledby={`admin-catalog-tab-${tab}`} style={{ gap: space[4] }}>
                {/* 072: a aba já nomeia a lista; aqui ficam a contagem e o botão de criar. */}
                <View style={[styles.header, { gap: space[3] }]}>
                    <View style={[styles.flex, { gap: space[0.5] }]}>
                        <MGText variant="title" accessibilityRole="header" nativeID={headingId}>{copy.title}</MGText>
                        {items && items.length > 0 ? (
                            <MGText variant="bodySmall" color="secondary" testID={`${copy.testID}-count`} accessibilityLiveRegion="polite">
                                {filtering ? `${filtered.length} de ${items.length} · ` : ''}{countLabel(copy, items)}
                            </MGText>
                        ) : null}
                    </View>
                    <MGButton
                        testID={`${copy.testID}-new`}
                        label={copy.newLabel}
                        variant="primary"
                        size="sm"
                        fullWidth={false}
                        disabled={query.isLoading || query.isError}
                        iconLeft={<MGIcon name="plus" size={16} color={query.isLoading || query.isError ? colors.state.disabledText : colors.text.inverse} />}
                        onPress={() => openSheet(tab, null)}
                    />
                </View>

                {items && items.length > 0 ? (
                    <MGFilterBar
                        label={`Filtrar ${copy.title.toLowerCase()}`}
                        testID="admin-catalog-filters"
                        trailing={filtering ? <MGButton testID="admin-catalog-clear" label="Limpar filtros" variant="tertiary" size="sm" fullWidth={false} onPress={clearFilters} /> : undefined}
                    >
                        <MGFilterBarItem width={desktop ? 320 : 'grow'}>
                            <MGTextField
                                testID="admin-catalog-search"
                                label={tab === 'services' ? 'Buscar por nome ou categoria' : 'Buscar por nome'}
                                placeholder={tab === 'types' ? 'Ex.: Groomer' : tab === 'categories' ? 'Ex.: Banho e Tosa' : 'Ex.: Banho'}
                                icon="search"
                                value={search}
                                onChangeText={setSearch}
                                autoCorrect={false}
                                maxLength={80}
                                returnKeyType="search"
                                compact={desktop}
                            />
                        </MGFilterBarItem>
                        <MGFilterBarItem width={desktop ? 'auto' : 'grow'}>
                            <MGFilterChips label="Situação" options={situationOptions} value={situation} onChange={setSituation} testIDPrefix="admin-catalog-status" />
                        </MGFilterBarItem>
                        {tab === 'services' ? (
                            <MGFilterBarItem width={desktop ? 'auto' : 'grow'}>
                                <MGFilterChips label="Categoria" options={categoryOptions} value={category} onChange={setCategory} testIDPrefix="admin-catalog-category" />
                            </MGFilterBarItem>
                        ) : null}
                    </MGFilterBar>
                ) : null}

                {notice ? <NoticeBanner testID={`${copy.testID}-notice`} notice={notice} /> : null}

                {query.isLoading ? (
                    <MGCard testID={`${copy.testID}-loading`}>
                        <View role="progressbar" aria-label={copy.loading} style={[styles.loading, { gap: space[3] }]}>
                            <ActivityIndicator color={colors.action.primary} />
                            <MGText variant="bodySmall" color="secondary">{copy.loading}</MGText>
                        </View>
                    </MGCard>
                ) : query.isError ? (
                    <MGCard testID={`${copy.testID}-error`}>
                        <MGErrorState message={copy.loadError} onRetry={() => query.refetch()} />
                    </MGCard>
                ) : !items || items.length === 0 ? (
                    <MGCard testID={`${copy.testID}-empty`}>
                        <MGEmptyState title={copy.emptyTitle} description={copy.emptyDescription} actionLabel={copy.newLabel} onAction={() => openSheet(tab, null)} />
                    </MGCard>
                ) : filtered.length === 0 ? (
                    <MGCard testID={`${copy.testID}-no-results`}>
                        <MGEmptyState
                            title="Nada encontrado com estes filtros"
                            description="Confira o nome ou mude a situação e a categoria."
                            actionLabel="Limpar filtros"
                            onAction={clearFilters}
                        />
                    </MGCard>
                ) : desktop ? (
                    <MGDataTable
                        testID={`${copy.testID}-table`}
                        label={copy.title}
                        columns={catalogColumns(copy, rowBusy, handlers)}
                        rows={filtered}
                        rowKey={item => item.id}
                        rowTestID={item => `${copy.testID}-row-${item.id}`}
                        rowLabel={item => `${item.name}, ${statusLabel(copy, item).toLowerCase()}`}
                    />
                ) : (
                    <View role="list" aria-labelledby={headingId} style={{ gap: space[2] }}>
                        {filtered.map(item => (
                            <CatalogRow
                                key={item.id}
                                copy={copy}
                                item={item}
                                busy={rowBusy === item.id}
                                onEdit={() => handlers.onEdit(item)}
                                onToggle={() => handlers.onToggle(item)}
                                onDelete={() => handlers.onDelete(item)}
                            />
                        ))}
                    </View>
                )}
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

const statusLabel = (copy: CatalogCopy, item: CatalogItem) => (item.is_active ? (copy.feminine ? 'Ativa' : 'Ativo') : (copy.feminine ? 'Inativa' : 'Inativo'))

function countLabel(copy: CatalogCopy, items: CatalogItem[]) {
    const active = items.filter(item => item.is_active).length
    const inactive = items.length - active
    const word = (count: number, on: boolean) => {
        const base = on ? 'ativ' : 'inativ'
        return `${count} ${base}${copy.feminine ? 'a' : 'o'}${count === 1 ? '' : 's'}`
    }
    return `${word(active, true)} · ${word(inactive, false)}`
}

/** Abas do catálogo: uma lista por vez, com a quantidade de itens de cada uma. */
function CatalogTabs({ active, counts, onChange, short }: { active: CatalogKind, counts: Partial<Record<CatalogKind, number>>, onChange: (kind: CatalogKind) => void, short: boolean }) {
    const { colors, space } = useMGTheme()
    const tabs = (
        <View role="tablist" aria-label="Listas do catálogo" style={[styles.tabs, short ? styles.tabsGrow : null, { gap: space[1], borderBottomColor: colors.border.subtle }]}>
            {KINDS.map(kind => (
                <CatalogTab key={kind} kind={kind} short={short} selected={kind === active} count={counts[kind]} onPress={() => onChange(kind)} />
            ))}
        </View>
    )
    // Celular estreito (320 px): as abas rolam na horizontal em vez de quebrar linha.
    return short ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabsGrow}>{tabs}</ScrollView> : tabs
}

function CatalogTab({ kind, selected, count, onPress, short }: { kind: CatalogKind, selected: boolean, count?: number, onPress: () => void, short: boolean }) {
    const { colors, space, radius } = useMGTheme()
    const [focused, setFocused] = useState(false)
    return (
        <Pressable
            testID={`admin-catalog-tab-${kind}`}
            nativeID={`admin-catalog-tab-${kind}`}
            role="tab"
            aria-selected={selected}
            accessibilityState={{ selected }}
            accessibilityLabel={count === undefined ? TAB_LABEL[kind] : `${TAB_LABEL[kind]}, ${count}`}
            onPress={onPress}
            onFocus={event => setFocused(isFocusVisible(event))}
            onBlur={() => setFocused(false)}
            style={state => [
                styles.tab,
                {
                    paddingHorizontal: short ? space[2] : space[3],
                    gap: short ? space[1] : space[2],
                    borderBottomColor: selected ? colors.text.primary : 'transparent',
                    backgroundColor: (state as { hovered?: boolean }).hovered && !selected ? colors.surface.canvas : 'transparent',
                    borderTopLeftRadius: radius.sm,
                    borderTopRightRadius: radius.sm,
                },
                focused ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: -2 } as unknown as ViewStyle) : null,
                { cursor: 'pointer' } as unknown as ViewStyle,
            ]}
        >
            <MGText variant="label" style={{ color: selected ? colors.text.primary : colors.text.secondary }} numberOfLines={1}>{short ? TAB_SHORT[kind] : TAB_LABEL[kind]}</MGText>
            {count !== undefined ? (
                <View style={[styles.tabCount, { backgroundColor: selected ? colors.text.primary : colors.surface.band, paddingHorizontal: space[2] }]}>
                    <MGText variant="caption" style={{ color: selected ? colors.text.inverse : colors.text.secondary }}>{String(count)}</MGText>
                </View>
            ) : null}
        </Pressable>
    )
}

function NoticeBanner({ notice, testID }: { notice: Notice, testID: string }) {
    const { colors, space, radius } = useMGTheme()
    return (
        <View
            testID={testID}
            role={notice.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            style={[styles.notice, {
                gap: space[2],
                padding: space[3],
                borderRadius: radius.md,
                backgroundColor: notice.tone === 'error' ? colors.feedback.errorSurface : colors.feedback.successSurface,
            }]}
        >
            <MGIcon name={notice.tone === 'error' ? 'circle-alert' : 'check'} size={18} color={notice.tone === 'error' ? colors.feedback.error : colors.feedback.success} />
            <MGText variant="bodySmall" style={{ flex: 1, color: colors.text.primary }}>{notice.text}</MGText>
        </View>
    )
}

type RowHandlers = { onEdit: (item: CatalogItem) => void, onToggle: (item: CatalogItem) => void, onDelete: (item: CatalogItem) => void }

/** 072: colunas da tabela do catálogo no computador. */
function catalogColumns(copy: CatalogCopy, busyId: string | null, handlers: RowHandlers): MGDataTableColumn<CatalogItem>[] {
    const columns: MGDataTableColumn<CatalogItem>[] = [
        { key: 'name', header: 'Nome', flex: 1.4, render: item => <MGText variant="label" numberOfLines={1}>{item.name}</MGText> },
    ]
    if (copy.kind === 'services') {
        columns.push({
            key: 'category', header: 'Categoria', flex: 1,
            render: item => <MGText variant="bodySmall" color="secondary" numberOfLines={1}>{item.category_name ?? 'Sem categoria'}</MGText>,
        })
    }
    columns.push(
        { key: 'status', header: 'Situação', width: 120, render: item => <MGBadge label={statusLabel(copy, item)} tone={item.is_active ? 'success' : 'neutral'} /> },
        {
            key: 'actions', header: 'Ações', width: 300, align: 'right',
            render: item => <RowActions item={item} busy={busyId === item.id} handlers={handlers} />,
        },
    )
    return columns
}

function RowActions({ item, busy, handlers, stacked = false }: { item: CatalogItem, busy: boolean, handlers: RowHandlers, stacked?: boolean }) {
    const { colors, space } = useMGTheme()
    return (
        <View style={[styles.actions, { gap: space[2] }]}>
            <MGButton
                label="Editar"
                accessibilityLabel={`Editar ${item.name}`}
                variant="tertiary"
                size="sm"
                fullWidth={false}
                disabled={busy}
                iconLeft={<MGIcon name="pencil" size={16} color={busy ? colors.state.disabledText : colors.action.link} />}
                onPress={() => handlers.onEdit(item)}
                // Empilhado: o ícone do botão sem contorno alinha com o nome do item.
                style={stacked ? { marginLeft: -space[3] } : undefined}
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
                onPress={busy ? undefined : () => handlers.onToggle(item)}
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
                onPress={() => handlers.onDelete(item)}
            />
        </View>
    )
}

type RowProps = {
    copy: CatalogCopy
    item: CatalogItem
    busy: boolean
    onEdit: () => void
    onToggle: () => void
    onDelete: () => void
}

/** Celular: cartão por item, com nome, situação, categoria e ações embaixo. */
function CatalogRow({ copy, item, busy, onEdit, onToggle, onDelete }: RowProps) {
    const { space } = useMGTheme()
    const status = statusLabel(copy, item)
    const category = copy.kind === 'services' ? (item.category_name ? `Categoria: ${item.category_name}` : 'Sem categoria') : null
    return (
        <View role="listitem" testID={`${copy.testID}-row-${item.id}`} aria-label={`${item.name}, ${status.toLowerCase()}`}>
            <MGCard padding={space[4]}>
                <View style={{ gap: space[3] }}>
                    <View style={[styles.flex, { gap: space[1] }]}>
                        <View style={[styles.nameLine, { gap: space[2] }]}>
                            <MGText variant="title" style={styles.name}>{item.name}</MGText>
                            <MGBadge label={status} tone={item.is_active ? 'success' : 'neutral'} />
                        </View>
                        {category ? <MGText variant="bodySmall" color="secondary">{category}</MGText> : null}
                    </View>
                    <RowActions item={item} busy={busy} stacked handlers={{ onEdit, onToggle, onDelete }} />
                </View>
            </MGCard>
        </View>
    )
}

const styles = StyleSheet.create({
    pageHeader: { flexDirection: 'row', alignItems: 'flex-end' },
    flex: { flex: 1, minWidth: 0 },
    // Botão "Novo" sempre à direita; o título quebra linha se faltar espaço (320 px).
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    name: { flexShrink: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    notice: { flexDirection: 'row', alignItems: 'flex-start' },
    tabs: { flexDirection: 'row', borderBottomWidth: 1 },
    // Dentro da rolagem horizontal: a linha de base ocupa a largura toda.
    tabsGrow: { flexGrow: 1 },
    tabsScroll: { flexGrow: 0 },
    tab: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderBottomWidth: 3, marginBottom: -1 },
    tabCount: { minWidth: 22, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
})
