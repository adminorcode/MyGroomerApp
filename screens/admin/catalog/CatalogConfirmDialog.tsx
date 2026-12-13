import { Modal, Pressable, View } from 'react-native'
import { MGButton, MGIcon, MGSheetScrim, MGText } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'

export type CatalogDialogAction = {
    label: string
    variant: 'primary' | 'destructive'
    onPress: () => void
}

type Props = {
    visible: boolean
    title: string
    message: string
    /** Motivo devolvido pela API (item em uso), em destaque. */
    reason?: string
    /** Erro da última tentativa; a caixa continua aberta para tentar de novo ou cancelar. */
    error?: string
    action?: CatalogDialogAction
    cancelLabel?: string
    busy: boolean
    onClose: () => void
}

/**
 * Confirmação do catálogo (063, AC-03/AC-04). Modal com a consequência explícita (DS 13.4):
 * desativar, excluir e o aviso de item em uso com a oferta de desativar.
 */
export default function CatalogConfirmDialog({ visible, title, message, reason, error, action, cancelLabel = 'Cancelar', busy, onClose }: Props) {
    const { colors, space, radius } = useMGTheme()

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? undefined : onClose}>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[4] }}>
                <MGSheetScrim visible={visible} />
                <Pressable accessibilityElementsHidden importantForAccessibility="no" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={busy ? undefined : onClose} />
                <View
                    testID="catalog-dialog"
                    accessibilityViewIsModal
                    role="alertdialog"
                    aria-modal
                    aria-label={title}
                    style={{ width: '100%', maxWidth: 440, backgroundColor: colors.surface.default, borderRadius: radius.lg, padding: space[5], gap: space[3] }}
                >
                    <MGText variant="subheading" accessibilityRole="header">{title}</MGText>
                    {reason ? (
                        <View testID="catalog-dialog-reason" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.warningSurface }}>
                            <MGIcon name="info" size={18} color={colors.feedback.warning} />
                            <MGText variant="bodySmall" style={{ flex: 1, color: colors.text.primary }}>{reason}</MGText>
                        </View>
                    ) : null}
                    <MGText variant="body" color="secondary">{message}</MGText>
                    {error ? (
                        <View testID="catalog-dialog-error" role="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.errorSurface }}>
                            <MGIcon name="circle-alert" size={18} color={colors.feedback.error} />
                            <MGText variant="bodySmall" style={{ flex: 1, color: colors.feedback.error }}>{error}</MGText>
                        </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap-reverse', justifyContent: 'flex-end', gap: space[2], marginTop: space[1] }}>
                        <MGButton label={cancelLabel} variant="secondary" fullWidth={false} disabled={busy} onPress={onClose} style={{ flexGrow: 1, flexBasis: 140 }} />
                        {action ? (
                            <MGButton
                                testID="catalog-dialog-confirm"
                                label={action.label}
                                variant={action.variant}
                                fullWidth={false}
                                loading={busy}
                                onPress={action.onPress}
                                style={{ flexGrow: 1, flexBasis: 140 }}
                            />
                        ) : null}
                    </View>
                </View>
            </View>
        </Modal>
    )
}
