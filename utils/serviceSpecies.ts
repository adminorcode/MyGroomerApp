import type { PetSpecies } from '../types/pet.types'
import type { PublicProfileService, ServiceSpecies } from '../types/provider.types'
import { formatMoney } from './formatMoney'

/** Plano 074: espécies que um serviço pode atender, na ordem de exibição. */
export const SERVICE_SPECIES: { value: ServiceSpecies, label: string }[] = [
    { value: 'dog', label: 'Cão' },
    { value: 'cat', label: 'Gato' },
]

export const OTHER_SPECIES_MESSAGE = 'Por enquanto, os agendamentos são só para cães e gatos.'

export function speciesPlural(species: ServiceSpecies) {
    return species === 'cat' ? 'gatos' : 'cães'
}

/** Motivo para o pet não usar o serviço, com o mesmo texto da API. */
export function speciesRefusal(species: PetSpecies, served: ServiceSpecies[]): string | null {
    if (species === 'other') return OTHER_SPECIES_MESSAGE
    return served.includes(species) ? null : `Este serviço não atende ${speciesPlural(species)}.`
}

/** "Só cães" ou "Só gatos"; nulo quando o serviço atende as duas espécies. */
export function onlySpeciesLabel(service: PublicProfileService): string | null {
    return service.species.length === 1 ? `Só ${speciesPlural(service.species[0])}` : null
}

/** Cão varia pelo porte, por isso "a partir de"; gato tem um preço só. */
export function servicePriceLines(service: PublicProfileService): string[] {
    const { dog, cat } = service.price_from
    if (dog != null && cat != null) return [`Cão a partir de ${formatMoney(dog)}`, `Gato ${formatMoney(cat)}`]
    if (cat != null) return [formatMoney(cat)]
    return [`A partir de ${formatMoney(dog ?? service.price)}`]
}
