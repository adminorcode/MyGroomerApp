import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MGButton, MGChip, MGIcon, MGIconButton, MGSheetScrim, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import type { CatalogError, CatalogInput, CatalogItem } from '../../../services/adminCatalog.service'
import type { CatalogCopy } from './catalogCopy'

type Props = {
    copy: CatalogCopy
    visible: boolean
    /** Item em edição; ausente ao criar. */
    item?: CatalogItem | null
    /** Categorias para o serviço (só a lista de serviços usa). */
    categories?: CatalogItem[]
    submitting: boolean
    error?: CatalogError | null
    onClose: () => void
    onSubmit: (input: CatalogInput) => void
}

/**
 * Criar e renomear (063, AC-02): nome obrigatório; erro da API (nome repetido) aparece no campo.
 * Serviço também escolhe a categoria (a API só aceita categoria ativa).
 */
export default function CatalogItemSheet({ copy, visible, item, categories = [], submitting, error, onClose, onSubmit }: Props) {
    const { colors, space, radius } = useMGTheme()
    const insets = useSafeAreaInsets()
    const isService = copy.kind === 'services'
    const [name, setName] = useState('')
    const [categoryId, setCategoryId] = useState<string | null>(null)
    const [localError, setLocalError] = useState<string | undefined>()
    const [categoryError, setCategoryError] = useState<string | undefined>()

    useEffect(() => {
        if (!visible) return
        setName(item?.name ?? '')
        setCategoryId(item?.category_id ?? null)
        setLocalError(undefined)
        setCategoryError(undefined)
    }, [visible, item])

    // Ativas e, na edição, a categoria atual mesmo inativa (para o serviço não perder a referência na tela).
    const choices = categories.filter(category => category.is_active || category.id === item?.category_id)
    // Criar serviço exige categoria ativa; renomear um serviço existente não depende disso.
    const noActiveCategory = isService && !item && !categories.some(category => category.is_active)

    const nameError = localError ?? (error?.field === 'name' ? error.message : undefined)
    const categoryMessage = categoryError ?? (error?.field === 'category_id' ? error.message : undefined)
    const generalError = error && !error.field ? error.message : undefined

    const submit = () => {
        if (submitting) return
        const trimmed = name.trim()
        let invalid = false
        if (!trimmed) {
            setLocalError(copy.nameRequired)
            invalid = true
        }
        if (isService && !categoryId) {
            setCategoryError('Escolha a categoria do serviço')
            invalid = true
        }
        if (invalid) return
        const input: CatalogInput = {}
        if (!item || trimmed !== item.name) input.name = trimmed
        // Só envia a categoria quando muda: a API recusa categoria inativa mesmo que seja a atual.
        if (isService && categoryId && categoryId !== (item?.category_id ?? null)) input.category_id = categoryId
        if (item && Object.keys(input).length === 0) {
            onClose()
            return
        }
        onSubmit(input)
    }

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}
            >
                <MGSheetScrim visible={visible} />
                <Pressable accessibilityElementsHidden importantForAccessibility="no" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} />
                <View
                    testID="catalog-sheet"
                    accessibilityViewIsModal
                    role="dialog"
                    aria-modal
                    aria-label={item ? copy.editTitle : copy.createTitle}
                    style={{
                        maxHeight: '90%',
                        width: '100%',
                        maxWidth: 560,
                        backgroundColor: colors.surface.default,
                        borderTopLeftRadius: radius.xl,
                        borderTopRightRadius: radius.xl,
                        overflow: 'hidden',
                    }}
                >
                    <View style={{ alignItems: 'center', paddingTop: space[2] }}>
                        <View style={{ width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.border.subtle }} />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingLeft: space[4], paddingRight: space[2], paddingTop: space[2] }}>
                        <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
                            {item ? copy.editTitle : copy.createTitle}
                        </MGText>
                        <MGIconButton
                            accessibilityLabel="Fechar"
                            icon={<MGIcon name="x" size={20} color={colors.text.primary} />}
                            onPress={onClose}
                        />
                    </View>
                    <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2] }}>
                        <MGTextField
                            testID="catalog-name"
                            label="Nome"
                            required
                            value={name}
                            onChangeText={text => {
                                setName(text)
                                if (localError) setLocalError(undefined)
                            }}
                            autoFocus
                            maxLength={copy.nameMaxLength}
                            returnKeyType="done"
                            onSubmitEditing={submit}
                            error={nameError}
                            helperText={nameError ? undefined : copy.nameMaxLength ? `Até ${copy.nameMaxLength} caracteres.` : undefined}
                        />
                        {isService ? (
                            <View style={{ gap: space[2], marginBottom: space[2] }}>
                                <MGText variant="label" nativeID="catalog-category-label">Categoria *</MGText>
                                {noActiveCategory ? (
                                    <MGText variant="bodySmall" color="secondary" testID="catalog-no-category">
                                        Nenhuma categoria ativa. Crie ou ative uma categoria antes de criar um serviço.
                                    </MGText>
                                ) : (
                                    <View role="radiogroup" aria-labelledby="catalog-category-label" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] }}>
                                        {choices.map(category => (
                                            <MGChip
                                                key={category.id}
                                                variant="choice"
                                                accessibilityRole="radio"
                                                label={category.is_active ? category.name : `${category.name} (inativa)`}
                                                selected={categoryId === category.id}
                                                invalid={Boolean(categoryMessage)}
                                                onPress={() => {
                                                    setCategoryId(category.id)
                                                    setCategoryError(undefined)
                                                }}
                                            />
                                        ))}
                                    </View>
                                )}
                                {categoryMessage ? (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                                        <MGIcon name="circle-alert" size={16} color={colors.feedback.error} />
                                        <MGText variant="bodySmall" color="error" role="alert" style={{ flexShrink: 1 }}>{categoryMessage}</MGText>
                                    </View>
                                ) : null}
                            </View>
                        ) : null}
                        {generalError ? (
                            <View testID="catalog-sheet-error" role="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.errorSurface }}>
                                <MGIcon name="circle-alert" size={18} color={colors.feedback.error} />
                                <MGText variant="bodySmall" style={{ flex: 1, color: colors.feedback.error }}>{generalError}</MGText>
                            </View>
                        ) : null}
                    </ScrollView>
                    <View style={{ padding: space[4], paddingBottom: space[4] + insets.bottom }}>
                        <MGButton
                            testID="catalog-save"
                            label="Salvar"
                            size="lg"
                            loading={submitting}
                            disabled={submitting || noActiveCategory}
                            onPress={submit}
                        />
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )
}
