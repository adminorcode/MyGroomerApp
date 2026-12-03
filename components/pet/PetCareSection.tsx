import { StyleSheet, View } from 'react-native'
import { MGBadge, MGIcon, MGText } from '../../design-system/components'
import type { MGBadgeTone } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { PET_CARE_KINDS, petVaccinationLabel } from '../../types/pet.types'
import type { PetCareKind, PetVaccinationStatus } from '../../types/pet.types'

export type { PetCareKind } from '../../types/pet.types'

type Props = {
    vaccinationStatus: PetVaccinationStatus | null
    care: { nothing_to_report: boolean; items: { kind: PetCareKind; detail: string | null }[] } | null
    testID?: string
}

const VACCINATION_TONE: Record<PetVaccinationStatus, MGBadgeTone> = {
    up_to_date: 'success',
    not_up_to_date: 'warning',
    unknown: 'neutral',
}

/**
 * Plano 054, AC-09: "Saúde e cuidados" na ficha do atendimento e no detalhe do
 * agendamento. Vacinação, cada item marcado com o detalhe e a linha "Não informado"
 * com os tipos não marcados. Com "Nada a informar", só essa frase.
 */
export default function PetCareSection({ vaccinationStatus, care, testID = 'pet-care-section' }: Props) {
    const { colors, space, radius } = useMGTheme()
    const items = care?.items ?? []
    const marked = new Set(items.map((item) => item.kind))
    const ordered = PET_CARE_KINDS.filter((type) => marked.has(type.kind)).map((type) => ({
        type,
        detail: items.find((item) => item.kind === type.kind)?.detail ?? null,
    }))
    const missing = PET_CARE_KINDS.filter((type) => !marked.has(type.kind)).map((type) => type.short)
    const nothingToReport = Boolean(care?.nothing_to_report)
    const answered = nothingToReport || ordered.length > 0
    const row = { gap: space[1], paddingVertical: space[2] }
    const divider = { borderTopWidth: 1, borderTopColor: colors.state.disabledSurface }

    return (
        <View testID={testID} style={{ gap: space[2] }}>
            <MGText variant="title" accessibilityRole="header" style={{ paddingHorizontal: space[1] }}>Saúde e cuidados</MGText>
            <View
                style={[
                    styles.card,
                    {
                        backgroundColor: colors.surface.default,
                        borderColor: colors.border.subtle,
                        borderRadius: radius.lg,
                        padding: space[4],
                    },
                ]}
            >
                <View testID={`${testID}-vaccination`} style={row}>
                    <MGText variant="caption" color="secondary">Vacinação em dia</MGText>
                    {vaccinationStatus ? (
                        <View style={styles.badge}>
                            <MGBadge
                                tone={VACCINATION_TONE[vaccinationStatus]}
                                label={petVaccinationLabel(vaccinationStatus)}
                                icon={vaccinationStatus === 'up_to_date'
                                    ? <MGIcon name="check" size={12} strokeWidth={2.5} color={colors.feedback.success} />
                                    : undefined}
                            />
                        </View>
                    ) : (
                        <MGText variant="body" color="secondary">Não informado</MGText>
                    )}
                </View>
                {nothingToReport ? (
                    <View testID={`${testID}-nothing`} style={[row, divider]}>
                        <MGText variant="caption" color="secondary">Outros cuidados</MGText>
                        <MGText variant="body">Nada a informar</MGText>
                    </View>
                ) : null}
                {!nothingToReport && ordered.map(({ type, detail }) => (
                    <View key={type.kind} testID={`${testID}-item-${type.kind}`} style={[row, divider]}>
                        <MGText variant="caption" color="secondary">{type.label}</MGText>
                        <MGText variant="body">{detail?.trim() ? detail : 'Sim, sem detalhes'}</MGText>
                    </View>
                ))}
                {!answered ? (
                    <View testID={`${testID}-unanswered`} style={[row, divider]}>
                        <MGText variant="caption" color="secondary">Outros cuidados</MGText>
                        <MGText variant="body" color="secondary">Não informado</MGText>
                    </View>
                ) : null}
                {answered && !nothingToReport && missing.length > 0 ? (
                    <MGText testID={`${testID}-missing`} variant="caption" color="secondary" style={{ paddingTop: space[2] }}>
                        {`Não informado: ${missing.join(', ')}.`}
                    </MGText>
                ) : null}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    card: {
        borderWidth: 1,
    },
    badge: {
        alignSelf: 'flex-start',
    },
})
