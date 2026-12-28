import { z } from 'zod'
import { weightKgError } from '../utils/weight'
import { PET_CARE_DETAIL_MAX, PET_CARE_KINDS, PET_VACCINATION_STATUSES } from '../types/pet.types'
import type { PetCareKind, PetVaccinationStatus } from '../types/pet.types'

const speciesValues = ['dog', 'cat', 'other'] as const
const sizeValues = ['small', 'medium', 'large'] as const
const vaccinationValues = PET_VACCINATION_STATUSES.map((item) => item.value)

/**
 * Plano 054: cada tipo de cuidado é uma caixa com o detalhe dela. O detalhe é
 * obrigatório em alergia, remédio e outros, e vai até 500 caracteres (como a API).
 */
const careItemSchema = (type: typeof PET_CARE_KINDS[number]) => z.object({
    checked: z.boolean(),
    detail: z.string(),
}).superRefine((value, ctx) => {
    if (!value.checked) return
    const detail = value.detail.trim()
    if (type.detailRequired && !detail) {
        ctx.addIssue({ code: 'custom', path: ['detail'], message: type.requiredMessage })
        return
    }
    if (detail.length > PET_CARE_DETAIL_MAX) {
        ctx.addIssue({ code: 'custom', path: ['detail'], message: `O detalhe deve ter no máximo ${PET_CARE_DETAIL_MAX} caracteres. Resuma antes de salvar` })
    }
})

const careShape = Object.fromEntries(
    PET_CARE_KINDS.map((type) => [type.kind, careItemSchema(type)]),
) as Record<PetCareKind, ReturnType<typeof careItemSchema>>

export const petFormSchema = z.object({
    name: z.string().trim().min(1, 'Informe o nome do pet').max(60, 'O nome deve ter no máximo 60 caracteres'),
    species: z.string().refine(
        (value): value is typeof speciesValues[number] => speciesValues.some((item) => item === value),
        'Informe a espécie',
    ),
    breed: z.string().trim().min(1, 'Informe a raça').max(80, 'A raça deve ter no máximo 80 caracteres'),
    // Plano 074: gato não tem porte; a obrigatoriedade para os demais está no `refine` do objeto.
    size: z.string().refine(
        (value): value is typeof sizeValues[number] | '' => value === '' || sizeValues.some((item) => item === value),
        'Informe o porte',
    ),
    age_years: z.string().superRefine((value, ctx) => {
        const trimmed = value.trim()
        if (!trimmed) {
            ctx.addIssue({ code: 'custom', message: 'Informe a idade em anos' })
            return
        }
        if (/^-\d+$/.test(trimmed)) {
            ctx.addIssue({ code: 'custom', message: 'A idade não pode ser negativa' })
            return
        }
        if (!/^\d+$/.test(trimmed)) {
            ctx.addIssue({ code: 'custom', message: 'Informe a idade em anos' })
            return
        }
        if (Number(trimmed) > 40) {
            ctx.addIssue({ code: 'custom', message: 'Informe uma idade de até 40 anos' })
        }
    }),
    weight_kg: z.string().superRefine((value, ctx) => {
        const message = weightKgError(value)
        if (message) ctx.addIssue({ code: 'custom', message })
    }),
    vaccination: z.string().refine(
        (value): value is PetVaccinationStatus => vaccinationValues.some((item) => item === value),
        'Informe a vacinação',
    ),
    care_nothing: z.boolean(),
    care: z.object(careShape),
}).refine((pet) => pet.species === 'cat' || pet.size !== '', {
    path: ['size'],
    message: 'Informe o porte',
    // Roda mesmo com outros campos inválidos, para os erros aparecerem juntos.
    when: ({ value }) => typeof value === 'object' && value !== null,
})

export type PetFormValues = z.output<typeof petFormSchema>
export type PetFormInput = z.input<typeof petFormSchema>
