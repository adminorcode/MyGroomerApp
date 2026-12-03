import { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { MGIcon, MGIconButton, MGText } from '../../design-system/components'
import { StepProgress } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { layout } from '../../constants/theme'

type Props = {
    title: string
    onBack: () => void
    backDisabled?: boolean
    step: { current: number, total: number, label: string, nextLabel?: string }
    children: ReactNode
    /** Rodapé fixo (StepFooter), fora da rolagem. */
    footer?: ReactNode
    testID?: string
}

/**
 * Plano 056, AC-01: passos do agendamento. Título com voltar, `StepProgress`
 * fixo no topo, conteúdo rolável na coluna máxima e rodapé fixo com `StepFooter`.
 */
export default function BookingFlowScaffold({ title, onBack, backDisabled, step, children, footer, testID }: Props) {
    const { colors, space } = useMGTheme()
    const column = { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' } as const

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.surface.canvas }}>
            <View testID={testID} style={[column, { paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[3], gap: space[2] }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], marginLeft: -space[3] }}>
                    <MGIconButton
                        accessibilityLabel="Voltar"
                        disabled={backDisabled}
                        icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
                        onPress={onBack}
                    />
                    <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }} numberOfLines={2}>{title}</MGText>
                </View>
                <StepProgress
                    testID={testID ? `${testID}-progress` : undefined}
                    current={step.current}
                    total={step.total}
                    label={step.label}
                    nextLabel={step.nextLabel}
                />
            </View>
            <ScrollView
                style={{ flex: 1, minHeight: 0 }}
                contentContainerStyle={[column, { paddingHorizontal: space[4], paddingBottom: space[6], gap: space[4] }]}
                keyboardShouldPersistTaps="handled"
            >
                {children}
            </ScrollView>
            {footer ? (
                <View style={{ backgroundColor: colors.surface.default, borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
                    <View style={column}>{footer}</View>
                </View>
            ) : null}
        </KeyboardAvoidingView>
    )
}
