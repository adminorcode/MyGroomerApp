import axios from 'axios'
import api from './api'

/**
 * Épico 060, ticket 063: escrita do catálogo pela conta admin.
 * Rotas dos planos 020 (`/professional-types`) e 035 (`/categories`, `/services`);
 * `include_inactive=true` é exclusivo do papel `admin` na API.
 */
export type CatalogKind = 'types' | 'categories' | 'services'

export type CatalogItem = {
    id: string
    name: string
    is_active: boolean
    /** Só serviços. */
    category_id?: string | null
    category_name?: string | null
}

const paths: Record<CatalogKind, string> = {
    types: '/professional-types',
    categories: '/categories',
    services: '/services',
}

// A lista de serviços é paginada (padrão 10). O catálogo do beta é pequeno; um teto alto traz tudo de uma vez.
const SERVICES_LIMIT = 500

export async function listCatalog(kind: CatalogKind): Promise<CatalogItem[]> {
    const params: Record<string, string | number> = { include_inactive: 'true' }
    if (kind === 'services') params.limit = SERVICES_LIMIT
    const response = await api.get(paths[kind], { params })
    return (response.data?.data ?? []) as CatalogItem[]
}

export type CatalogInput = { name?: string, is_active?: boolean, category_id?: string }

export async function createCatalogItem(kind: CatalogKind, input: CatalogInput): Promise<CatalogItem> {
    const response = await api.post(paths[kind], input)
    return response.data?.data as CatalogItem
}

export async function updateCatalogItem(kind: CatalogKind, id: string, input: CatalogInput): Promise<CatalogItem> {
    const response = await api.patch(`${paths[kind]}/${id}`, input)
    return response.data?.data as CatalogItem
}

export async function deleteCatalogItem(kind: CatalogKind, id: string): Promise<void> {
    await api.delete(`${paths[kind]}/${id}`)
}

/** Erro da API separado por destino: o nome vai para o campo; o resto aparece na folha ou no aviso. */
export type CatalogError = { status?: number, message: string, field?: 'name' | 'category_id' }

export function readCatalogError(error: unknown): CatalogError {
    if (axios.isAxiosError(error)) {
        if (!error.response) return { message: 'Não foi possível conectar. Verifique sua internet e tente novamente.' }
        const data = error.response.data as { message?: unknown, errors?: { field?: string, message?: string }[] } | undefined
        const status = error.response.status
        // Validação do zod: { message: 'Dados inválidos', errors: [{ field, message }] }.
        const issue = data?.errors?.find(item => item.field === 'name' || item.field === 'category_id')
        if (issue?.message) return { status, message: issue.message, field: issue.field as 'name' | 'category_id' }
        const message = typeof data?.message === 'string' ? data.message : 'Não foi possível concluir a operação.'
        // 409 de nome repetido ("Já existe ... com esse nome") pertence ao campo.
        if (status === 409 && /nome/i.test(message)) return { status, message, field: 'name' }
        if (/categoria/i.test(message) && status === 400) return { status, message, field: 'category_id' }
        return { status, message }
    }
    return { message: error instanceof Error ? error.message : 'Não foi possível concluir a operação.' }
}
