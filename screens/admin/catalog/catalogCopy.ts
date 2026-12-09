import type { CatalogKind } from '../../../services/adminCatalog.service'

/** Textos de cada lista do catálogo (063). Gênero do substantivo para concordância das mensagens. */
export type CatalogCopy = {
    kind: CatalogKind
    /** Título da lista. */
    title: string
    /** Substantivo em minúscula ("tipo", "categoria"). */
    noun: string
    /** Com artigo e maiúscula ("O tipo", "A categoria"). */
    withArticle: string
    feminine: boolean
    newLabel: string
    createTitle: string
    editTitle: string
    nameRequired: string
    nameMaxLength?: number
    loading: string
    loadError: string
    emptyTitle: string
    emptyDescription: string
    testID: string
}

export const catalogCopy: Record<CatalogKind, CatalogCopy> = {
    types: {
        kind: 'types',
        title: 'Tipos de profissional',
        noun: 'tipo',
        withArticle: 'O tipo',
        feminine: false,
        newLabel: 'Novo tipo',
        createTitle: 'Novo tipo de profissional',
        editTitle: 'Editar tipo',
        // Mesmas mensagens e limite da API (plano 020).
        nameRequired: 'Informe o nome do tipo',
        nameMaxLength: 80,
        loading: 'Carregando tipos de profissional…',
        loadError: 'Não foi possível carregar os tipos de profissional. Tente novamente.',
        emptyTitle: 'Nenhum tipo de profissional',
        emptyDescription: 'Crie o primeiro tipo para os profissionais escolherem no cadastro.',
        testID: 'catalog-types',
    },
    categories: {
        kind: 'categories',
        title: 'Categorias',
        noun: 'categoria',
        withArticle: 'A categoria',
        feminine: true,
        newLabel: 'Nova categoria',
        createTitle: 'Nova categoria',
        editTitle: 'Editar categoria',
        nameRequired: 'Informe o nome da categoria',
        loading: 'Carregando categorias…',
        loadError: 'Não foi possível carregar as categorias. Tente novamente.',
        emptyTitle: 'Nenhuma categoria',
        emptyDescription: 'Crie uma categoria para agrupar os serviços.',
        testID: 'catalog-categories',
    },
    services: {
        kind: 'services',
        title: 'Serviços',
        noun: 'serviço',
        withArticle: 'O serviço',
        feminine: false,
        newLabel: 'Novo serviço',
        createTitle: 'Novo serviço',
        editTitle: 'Editar serviço',
        nameRequired: 'Informe o nome do serviço',
        loading: 'Carregando serviços…',
        loadError: 'Não foi possível carregar os serviços. Tente novamente.',
        emptyTitle: 'Nenhum serviço',
        emptyDescription: 'Crie um serviço dentro de uma categoria ativa.',
        testID: 'catalog-services',
    },
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Tipo criado.", "Categoria desativada." */
export function doneMessage(copy: CatalogCopy, verb: 'criad' | 'salv' | 'ativad' | 'desativad' | 'excluíd') {
    return `${capitalize(copy.noun)} ${verb}${copy.feminine ? 'a' : 'o'}.`
}

/** Explicação da desativação (AC-03): some para tutores e profissionais; nada é apagado. */
export function deactivateExplanation(copy: CatalogCopy) {
    const gone = copy.feminine ? 'ativada' : 'ativado'
    return `${copy.withArticle} some para tutores e profissionais até ser ${gone} de novo. Nada é apagado.`
}
