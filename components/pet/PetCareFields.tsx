import { Pressable, View } from 'react-native'
import { Control, Controller, FieldErrors, UseFormSetValue, useWatch } from 'react-hook-form'
import { CheckboxRow } from '../../design-system/patterns'
import { MGDivider, MGIcon, MGText, MGTextField } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { PET_CARE_DETAIL_MAX, PET_CARE_KINDS, PetCareKind } from '../../types/pet.types'
import type { PetFormInput, PetFormValues } from '../../validators/pet.validator'

type Props = {
    control: Control<PetFormInput, unknown, PetFormValues>
    setValue: UseFormSetValue<PetFormInput>
    errors: FieldErrors<PetFormInput>
    open: boolean
    onToggle: () => void
    /** Erro da API em `care.nothing_to_report`. */
    nothingError?: string
}

/**
 * Plano 054, AC-06: "Outros cuidados", fechado por padrão. Aberto, mostra as seis
 * caixas (cada uma revela o campo dela) e, após um divisor, "Nada a informar".
 */
export default function PetCareFields({ control, setValue, errors, open, onToggle, nothingError }: Props) {
    const { colors, space } = useMGTheme()
    const care = useWatch({ control, name: 'care' })
    const nothing = useWatch({ control, name: 'care_nothing' })
    const marked = PET_CARE_KINDS.filter((type) => care?.[type.kind]?.checked).length
    const summary = nothing
        ? 'Nada a informar'
        : marked > 0
            ? `${marked} ${marked === 1 ? 'cuidado marcado' : 'cuidados marcados'}`
            : 'Opcional · alergias, remédios, comportamento'

    const toggleKind = (kind: PetCareKind, next: boolean) => {
        setValue(`care.${kind}.checked`, next, { shouldDirty: true })
        // Ao desmarcar, o campo some e o texto digitado é descartado.
        if (!next) setValue(`care.${kind}.detail`, '', { shouldDirty: true, shouldValidate: false })
        if (next && nothing) setValue('care_nothing', false, { shouldDirty: true })
    }

    const toggleNothing = (next: boolean) => {
        setValue('care_nothing', next, { shouldDirty: true })
        if (!next) return
        for (const type of PET_CARE_KINDS) {
            setValue(`care.${type.kind}.checked`, false, { shouldDirty: true })
            setValue(`care.${type.kind}.detail`, '', { shouldDirty: true })
        }
    }

    return (
        <View style={{ gap: space[3] }}>
            <Pressable
                testID="pet-care-toggle"
                accessibilityRole="button"
                accessibilityLabel={`Outros cuidados. ${summary}`}
                accessibilityState={{ expanded: open }}
                aria-expanded={open}
                onPress={onToggle}
                style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space[3],
                    paddingTop: space[3],
                    minHeight: 44,
                    borderTopWidth: 1,
                    borderTopColor: colors.state.disabledSurface,
                    opacity: pressed ? 0.7 : 1,
                })}
            >
                <View style={{ flex: 1, minWidth: 0 }}>
                    <MGText variant="title">Outros cuidados</MGText>
                    <MGText variant="caption" color="secondary">{summary}</MGText>
                </View>
                <MGText variant="label" color="link">{open ? 'Fechar' : marked > 0 || nothing ? 'Editar' : 'Adicionar'}</MGText>
                <MGIcon name={open ? 'chevron-up' : 'plus'} size={18} strokeWidth={2.2} color={colors.action.link} />
            </Pressable>
            {open ? (
                <View testID="pet-care-fields" accessibilityRole={'group' as never} accessibilityLabel="Algo que o profissional precisa saber?">
                    <MGText variant="label">Algo que o profissional precisa saber?</MGText>
                    <MGText variant="caption" color="secondary">Marque o que se aplica.</MGText>
                    {PET_CARE_KINDS.map((type) => {
                        const item = care?.[type.kind]
                        const detailError = errors.care?.[type.kind]?.detail?.message
                        const length = item?.detail?.trim().length ?? 0
                        return (
                            <CheckboxRow
                                key={type.kind}
                                testID={`pet-care-${type.kind}`}
                                label={type.label}
                                checked={Boolean(item?.checked)}
                                onChange={(next) => toggleKind(type.kind, next)}
                            >
                                <Controller
                                    control={control}
                                    name={`care.${type.kind}.detail`}
                                    render={({ field: { onChange, onBlur, value, ref } }) => (
                                        <MGTextField
                                            ref={ref}
                                            testID={`pet-care-${type.kind}-detail`}
                                            label={type.detailLabel}
                                            accessibilityLabel={type.detailLabel}
                                            required={type.detailRequired}
                                            placeholder={type.kind === 'other' ? 'Descreva com suas palavras' : type.detailRequired ? undefined : 'Opcional'}
                                            value={value}
                                            onChangeText={onChange}
                                            onBlur={onBlur}
                                            multiline={type.kind === 'other'}
                                            numberOfLines={type.kind === 'other' ? 4 : undefined}
                                            textAlignVertical={type.kind === 'other' ? 'top' : undefined}
                                            style={type.kind === 'other' ? { minHeight: 96 } : undefined}
                                            helperText={length > PET_CARE_DETAIL_MAX || type.kind === 'other' ? `${length}/${PET_CARE_DETAIL_MAX}` : undefined}
                                            error={detailError}
                                            compact
                                        />
                                    )}
                                />
                            </CheckboxRow>
                        )
                    })}
                    <MGDivider space={space[2]} />
                    <CheckboxRow
                        testID="pet-care-nothing"
                        label="Nada a informar"
                        checked={Boolean(nothing)}
                        onChange={toggleNothing}
                    />
                    {nothingError ? (
                        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                            <MGIcon name="circle-alert" size={14} color={colors.feedback.error} />
                            <MGText variant="caption" color="error">{nothingError}</MGText>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    )
}
