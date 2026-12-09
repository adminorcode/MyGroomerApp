import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AdminReviewHideReason,
  AdminReviewsQuery,
  hideAdminReview,
  listAdminReviews,
  restoreAdminReview,
} from '../services/adminReviews.service'

export const adminReviewsKey = (query: AdminReviewsQuery) =>
  ['admin-reviews', query.rating ?? null, query.provider ?? '', query.status ?? null, query.page ?? 1] as const

/** Lista da seção Avaliações (066, AC-01). Mantém o resultado anterior enquanto a nova consulta carrega. */
export const useAdminReviews = (query: AdminReviewsQuery) => useQuery({
  queryKey: adminReviewsKey(query),
  queryFn: () => listAdminReviews(query),
  placeholderData: keepPreviousData,
  retry: false,
})

/** Ocultar (AC-03) e restaurar (AC-06): refaz a lista do admin e as avaliações públicas em cache. */
export const useHideReview = (reviewId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reason, note }: { reason: AdminReviewHideReason, note?: string }) => hideAdminReview(reviewId, reason, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
    },
  })
}

export const useRestoreReview = (reviewId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reason: string) => restoreAdminReview(reviewId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
    },
  })
}
