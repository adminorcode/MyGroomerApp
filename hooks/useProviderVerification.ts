import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getProviderVerification,
  ProviderVerification,
  requestProviderVerification,
} from '../services/providerVerification.service'
import { useAuthStore } from '../store/authStore'

export const providerVerificationKey = (userId: string | null | undefined) => ['provider-verification', userId ?? null] as const

/** Plano 058: situação da validação do cadastro do profissional logado. */
export const useProviderVerification = (enabled = true) => {
  const userId = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: providerVerificationKey(userId),
    queryFn: getProviderVerification,
    enabled: enabled && Boolean(userId),
    retry: false,
  })
}

/** Envia o cadastro para validação. Reenviar sem mudança devolve o mesmo pedido (200). */
export const useRequestProviderVerification = () => {
  const queryClient = useQueryClient()
  const userId = useAuthStore((state) => state.user?.id)
  return useMutation({
    mutationFn: requestProviderVerification,
    onSuccess: (situation: ProviderVerification) => {
      queryClient.setQueryData(providerVerificationKey(userId), situation)
      void queryClient.invalidateQueries({ queryKey: ['own-public-profile'] })
    },
  })
}
