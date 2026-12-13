import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  acceptInvite,
  cancelAdminInvite,
  createAdminInvite,
  getAdminTeam,
  lookupInvite,
  resendAdminInvite,
} from '../services/adminInvites.service'
import { useAuthStore } from '../store/authStore'
import { useRegistrationNavigation } from '../store/registrationNavigation'

export const adminTeamKey = ['admin-team'] as const

/** Seção Equipe (070, AC-01): admins ativos e convites pendentes. */
export const useAdminTeam = () => useQuery({ queryKey: adminTeamKey, queryFn: getAdminTeam, retry: false })

const useRefreshTeam = () => {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: adminTeamKey })
}

export const useCreateInvite = () => {
  const refresh = useRefreshTeam()
  return useMutation({ mutationFn: createAdminInvite, onSuccess: refresh })
}

export const useResendInvite = () => {
  const refresh = useRefreshTeam()
  return useMutation({ mutationFn: resendAdminInvite, onSuccess: refresh })
}

export const useCancelInvite = () => {
  const refresh = useRefreshTeam()
  return useMutation({ mutationFn: cancelAdminInvite, onSuccess: refresh })
}

/** Tela pública do link (AC-03). */
export const useInviteLookup = (token: string) => useQuery({
  queryKey: ['admin-invite-lookup', token],
  queryFn: () => lookupInvite(token),
  retry: false,
  enabled: Boolean(token),
})

/** Aceite: guarda a sessão devolvida e a raiz troca para a área de admin. */
export const useAcceptInvite = () => useMutation({
  mutationFn: acceptInvite,
  onSuccess: data => {
    useRegistrationNavigation.getState().setUserId(null)
    useAuthStore.getState().setAuth(data.token, data.user)
  },
})
