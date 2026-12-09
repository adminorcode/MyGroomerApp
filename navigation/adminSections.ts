import type { ComponentType } from 'react'
import type { PathConfig } from '@react-navigation/native'
import type { MGIconName } from '../design-system/components/MGIcon'
import type { AdminTabParamList } from './types'

/**
 * Uma seção da área de admin (épico 060). A lista abaixo é a única fonte do menu lateral (web larga),
 * da barra inferior rolável (celular), dos atalhos do Início e das URLs `/admin/...`.
 *
 * Como um ticket acrescenta a sua seção (aditivo, sem mudar as entradas existentes):
 * 1. em `navigation/types.ts`, acrescente a chave em `AdminTabParamList`
 *    (ex.: `AdminUsersTab: NavigatorScreenParams<AdminUsersStackParamList> | undefined`);
 * 2. acrescente UMA entrada no fim de `adminSections`, com o componente (tela ou stack próprio)
 *    carregado por `getComponent`.
 * Seção não entregue não tem entrada e, portanto, não aparece.
 */
export type AdminSection = {
    /** Nome da rota no navegador do admin; chave de `AdminTabParamList`. */
    key: keyof AdminTabParamList
    /** Rótulo curto do menu e da barra (até ~14 caracteres para caber em 320 px sem corte). */
    label: string
    /** Uma linha que explica a seção no atalho do Início. */
    description: string
    icon: MGIconName
    /** Tela ou navegador (ex.: stack com lista e detalhe) da seção. `require` evita ciclo de import. */
    getComponent: () => ComponentType<any>
    /**
     * URL da seção relativa a `/admin`. String para tela única (`'usuarios'` → `/admin/usuarios`);
     * `PathConfig` para stack (`{ path: 'usuarios', screens: { AdminUsers: '', AdminUserDetail: ':userId' } }`).
     */
    linking: string | PathConfig<object>
    /** Prefixo dos testIDs: item do menu `${testID}-nav` e atalho do Início `${testID}-shortcut`. */
    testID: string
    /** Atalho no Início. Padrão `true`; o próprio Início fica fora. */
    showOnHome?: boolean
}

export const adminSections: AdminSection[] = [
    // 061 — Início do admin.
    {
        key: 'AdminHomeTab',
        label: 'Início',
        description: 'Resumo e atalhos da área de admin',
        icon: 'house',
        getComponent: () => require('../screens/admin/AdminHomeScreen').default,
        linking: '',
        testID: 'admin-section-home',
        showOnHome: false,
    },
    // Próximos tickets do épico: acrescente a sua entrada abaixo desta linha.
    // 062 — Cadastros (fila de validação).
    {
        key: 'AdminVerificationsTab',
        label: 'Cadastros',
        description: 'Revise documentos e fotos e aprove ou devolva cadastros',
        icon: 'badge-check',
        getComponent: () => require('./AdminVerificationsStackNavigator').default,
        linking: { path: 'cadastros', screens: { AdminVerifications: '', AdminVerificationDetail: ':requestId' } },
        testID: 'admin-section-verifications',
    },
    // 064 — Atendimentos (só leitura, D10).
    {
        key: 'AdminBookingsTab',
        label: 'Atendimentos',
        description: 'Consulte pedidos por status, período ou nome',
        icon: 'calendar-days',
        getComponent: () => require('./AdminBookingsStackNavigator').default,
        linking: { path: 'atendimentos', screens: { AdminBookings: '', AdminBookingDetail: ':bookingId' } },
        testID: 'admin-section-bookings',
    },
    // 063 — Catálogo.
    {
        key: 'AdminCatalogTab',
        label: 'Catálogo',
        description: 'Tipos de profissional, categorias e serviços',
        icon: 'grid',
        getComponent: () => require('../screens/admin/catalog/AdminCatalogScreen').default,
        linking: 'catalogo',
        testID: 'admin-section-catalog',
    },
    // 065 — Usuários.
    {
        key: 'AdminUsersTab',
        label: 'Usuários',
        description: 'Busque contas, suspenda e reative com motivo',
        icon: 'user',
        getComponent: () => require('./AdminUsersStackNavigator').default,
        linking: { path: 'usuarios', screens: { AdminUsers: '', AdminUserDetail: ':userId' } },
        testID: 'admin-section-users',
    },
    // 067 — Denúncias.
    {
        key: 'AdminReportsTab',
        label: 'Denúncias',
        description: 'Analise denúncias, arquive, conclua ou suspenda',
        icon: 'circle-alert',
        getComponent: () => require('./AdminReportsStackNavigator').default,
        linking: { path: 'denuncias', screens: { AdminReports: '', AdminReportDetail: ':reportId' } },
        testID: 'admin-section-reports',
    },
    // 066 — Avaliações.
    {
        key: 'AdminReviewsTab',
        label: 'Avaliações',
        description: 'Revise avaliações, oculte e restaure com motivo',
        icon: 'star',
        getComponent: () => require('../screens/admin/reviews/AdminReviewsScreen').default,
        linking: 'avaliacoes',
        testID: 'admin-section-reviews',
    },
    // 070 — Equipe (convite de admin por e-mail).
    {
        key: 'AdminTeamTab',
        label: 'Equipe',
        description: 'Admins ativos e convites por e-mail',
        icon: 'shield-check',
        getComponent: () => require('../screens/admin/team/AdminTeamScreen').default,
        linking: 'equipe',
        testID: 'admin-section-team',
    },
]

/** Configuração de linking das seções, aninhada em `Admin: { path: 'admin' }` (`navigation/index.tsx`). */
export function adminLinkingScreens() {
    return Object.fromEntries(adminSections.map(section => [section.key, section.linking])) as Record<string, string | PathConfig<object>>
}
