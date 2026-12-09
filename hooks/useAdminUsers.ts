import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AccountActionResult,
  getAdminUser,
  listAdminUsers,
  reactivateAdminUser,
  suspendAdminUser,
} from '../services/adminUsers.service'

export const adminUsersKey = (q: string, page: number) => ['admin-users', q, page] as const
export const adminUserKey = (userId: string) => ['admin-user', userId] as const

/** Busca da seção Usuários (065, AC-01). Mantém o resultado anterior enquanto a nova busca carrega. */
export const useAdminUsers = (q: string, page = 1) => useQuery({
  queryKey: adminUsersKey(q, page),
  queryFn: () => listAdminUsers({ q, page }),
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
