import { PET_CARE_KINDS, Pet, PetCare, PetSize, PetVaccinationStatus } from '../types/pet.types'
import { PetFormValues } from '../validators/pet.validator'
import { parseWeightKg } from '../utils/weight'
import api from './api'

export type PetPhotoBody = {
    name: string
    mime_type: 'image/jpeg' | 'image/png'
    size: number
    base64: string
}

export type SavePetBody = {
    name: string
    species: Pet['species']
    breed: string
    /** Ausente para gato (plano 074). */
    size?: PetSize
    age_years: number
    weight_kg: number
    photo?: PetPhotoBody
    vaccination_status: PetVaccinationStatus
    /** Plano 054: o app sempre manda `care`; no PATCH ele substitui os itens e a marcação. */
    care: PetCare
}

export const toPetBody = (values: PetFormValues, photo?: PetPhotoBody | null): SavePetBody => ({
    name: values.name.trim(),
    species: values.species,
    breed: values.breed.trim(),
    ...(values.species !== 'cat' && values.size ? { size: values.size } : {}),
    age_years: Number(values.age_years),
    weight_kg: parseWeightKg(values.weight_kg) ?? 0,
    ...(photo ? { photo } : {}),
    vaccination_status: values.vaccination,
    care: toPetCare(values),
})

/** Itens marcados, na ordem da tabela de tipos. "Nada a informar" vai sem itens. */
export const toPetCare = (values: Pick<PetFormValues, 'care' | 'care_nothing'>): PetCare => {
    if (values.care_nothing) return { nothing_to_report: true, items: [] }
    return {
        nothing_to_report: false,
        items: PET_CARE_KINDS
            .filter((type) => values.care[type.kind].checked)
            .map((type) => ({ kind: type.kind, detail: values.care[type.kind].detail.trim() || null })),
    }
}

export const listPets = async () => {
    const response = await api.get('/pets')
    return response.data as { success: boolean, data: Pet[] }
}

export const findPet = async (petId: string) => {
    const response = await api.get(`/pets/${petId}`)
    return response.data as { success: boolean, data: Pet }
}

export const createPet = async (pet: SavePetBody) => {
    const response = await api.post('/pets', pet)
    return response.data as { success: boolean, data: Pet }
}

export const updatePet = async (petId: string, pet: SavePetBody) => {
    const response = await api.patch(`/pets/${petId}`, pet)
    return response.data as { success: boolean, data: Pet }
}
