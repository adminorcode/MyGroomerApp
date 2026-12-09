import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import {
  approveVerification,
  getPendingVerifications,
  getVerificationDetail,
  returnVerification,
} from '../services/adminVerifications.service'

/** Ticket 062: chaves e consultas da fila "Cadastros" do admin. */
export const adminVerificationKeys = {
  queue: ['admin-verifications', 'pending'] as const,
  detail: (requestId: string) => ['admin-verifications', 'detail', requestId] as const,
}

export const usePendingVerifications = () =>
  useQuery({ queryKey: adminVerificationKeys.queue, queryFn: getPendingVerifications, retry: false })

export const useVerificationDetail = (requestId: string) =>
  useQuery({ queryKey: adminVerificationKeys.detail(requestId), queryFn: () => getVerificationDetail(requestId), retry: false })

/** 409 da API: outra pessoa já decidiu o pedido (AC-09). */
export const isAlreadyDecided = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 409

/**
 * Aprovar ou devolver. Em sucesso ou em 409 (decisão concorrente), a fila e o detalhe são
 * recarregados, para a tela mostrar o estado real e não permitir uma segunda decisão.
 */
export const useDecideVerification = (requestId: string) => {
  const queryClient = useQueryClient()
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: adminVerificationKeys.queue }),
    queryClient.invalidateQueries({ queryKey: adminVerificationKeys.detail(requestId) }),
  ])
  return useMutation({
    mutationFn: (input: { decision: 'approve' } | { decision: 'return', reason: string }) =>
      input.decision === 'approve' ? approveVerification(requestId) : returnVerification(requestId, input.reason),
    onSuccess: () => { void refresh() },
    onError: (error) => { if (isAlreadyDecided(error)) void refresh() },
  })
}
