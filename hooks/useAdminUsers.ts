import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminUserRole, AdminUserSituation } from '../services/adminUsers.service'
import {
  AccountActionResult,
  AdminUserUpdateInput,
  getAdminUser,
  listAdminUsers,
  reactivateAdminUser,
  suspendAdminUser,
  updateAdminUser,
} from '../services/adminUsers.service'

export type AdminUsersFilters = { role?: AdminUserRole | null, status?: AdminUserSituation | null }
export const adminUsersKey = (q: string, page: number, filters: AdminUsersFilters = {}) => ['admin-users', q, page, filters.role ?? null, filters.status ?? null] as const
export const adminUserKey = (userId: string) => ['admin-user', userId] as const

/** Busca da seção Usuários (065, AC-01). Mantém o resultado anterior enquanto a nova busca carrega. */
export const useAdminUsers = (q: string, page = 1, filters: AdminUsersFilters = {}) => useQuery({
  queryKey: adminUsersKey(q, page, filters),
  queryFn: () => listAdminUsers({ q, page, ...filters }),
  placeholderData: keepPreviousData,
  retry: false,
})

export const useAdminUser = (userId: string) => useQuery({
  queryKey: adminUserKey(userId),
  queryFn: () => getAdminUser(userId),
  retry: false,
})

/** Suspender ou reativar (AC-03, AC-06): atualiza o detalhe com a resposta e refaz as buscas. */
export const useAccountAction = (userId: string, action: 'suspend' | 'reactivate') => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reason: string) => (action === 'suspend' ? suspendAdminUser(userId, reason) : reactivateAdminUser(userId, reason)),
    onSuccess: (result: AccountActionResult) => {
      queryClient.setQueryData(adminUserKey(userId), result.data)
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
  })
}

/** Edição da conta (075): atualiza o detalhe com a resposta e refaz as buscas. */
export const useUpdateAdminUser = (userId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AdminUserUpdateInput) => updateAdminUser(userId, input),
    onSuccess: result => {
      queryClient.setQueryData(adminUserKey(userId), result.data)
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
  })
}
