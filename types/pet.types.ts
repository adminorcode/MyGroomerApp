export const PET_SPECIES = [
    { value: 'dog', label: 'Cão' },
    { value: 'cat', label: 'Gato' },
    { value: 'other', label: 'Outro' },
] as const

export const PET_SIZES = [
    { value: 'small', label: 'Pequeno' },
    { value: 'medium', label: 'Médio' },
    { value: 'large', label: 'Grande' },
] as const

export type PetSpecies = typeof PET_SPECIES[number]['value']
export type PetSize = typeof PET_SIZES[number]['value']

export const PET_VACCINATION_STATUSES = [
    { value: 'up_to_date', label: 'Sim' },
    { value: 'not_up_to_date', label: 'Não' },
    { value: 'unknown', label: 'Não sei' },
] as const

export type PetVaccinationStatus = typeof PET_VACCINATION_STATUSES[number]['value']

/**
 * Plano 054: tipos de cuidado na ordem da API. `label` é a caixa do formulário,
 * `short` entra na linha "Não informado" da ficha e `detailRequired` espelha a API.
 */
export const PET_CARE_KINDS = [
    { kind: 'allergy', label: 'Alergia', short: 'alergia', detailLabel: 'Qual alergia?', detailRequired: true, requiredMessage: 'Informe qual alergia' },
    { kind: 'dryer_stress', label: 'Medo ou estresse com secador', short: 'estresse com secador', detailLabel: 'Como lidar?', detailRequired: false, requiredMessage: '' },
    { kind: 'stranger_agitation', label: 'Fica agitado com estranhos', short: 'agitação com estranhos', detailLabel: 'Como lidar?', detailRequired: false, requiredMessage: '' },
    { kind: 'medication', label: 'Toma remédio', short: 'remédios', detailLabel: 'Qual remédio e horário?', detailRequired: true, requiredMessage: 'Informe o remédio' },
    { kind: 'senior_special_care', label: 'Idoso ou precisa de cuidado especial', short: 'cuidado especial', detailLabel: 'Qual cuidado?', detailRequired: false, requiredMessage: '' },
    { kind: 'other', label: 'Outros', short: 'outros', detailLabel: 'O que mais o profissional precisa saber?', detailRequired: true, requiredMessage: 'Informe o que o profissional precisa saber' },
] as const

export type PetCareKind = typeof PET_CARE_KINDS[number]['kind']

export const PET_CARE_DETAIL_MAX = 500

export type PetCareItem = {
    kind: PetCareKind
    detail: string | null
}

export type PetCare = {
    nothing_to_report: boolean
    items: PetCareItem[]
}

export function petVaccinationLabel(status: PetVaccinationStatus | null | undefined) {
    return PET_VACCINATION_STATUSES.find((item) => item.value === status)?.label ?? 'Não informado'
}

export type Pet = {
    id: string
    owner_id: string
    name: string
    species: PetSpecies
    breed: string
    /** Plano 074: gato não tem porte. */
    size: PetSize | null
    age_years: number
    photo_url: string | null
    photo_id: string | null
    has_photo: boolean
    weight_kg: number | null
    vaccination_status: PetVaccinationStatus | null
    care: PetCare
    created_at?: string
    updated_at?: string
}

export function petSpeciesLabel(species: string) {
    return PET_SPECIES.find((item) => item.value === species)?.label ?? species
}

export function petSizeLabel(size: string) {
    return PET_SIZES.find((item) => item.value === size)?.label ?? size
}
