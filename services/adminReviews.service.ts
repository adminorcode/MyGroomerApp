import api from './api'

/** Contrato de `/admin/reviews` (ticket 066). Detalhes em `Plans/060-admin-area/066-review-moderation/BACKEND.md`. */
export type AdminReviewHideReason = 'offensive' | 'personal_data' | 'unrelated'
export type AdminReviewStatus = 'visible' | 'hidden'
export type AdminReviewNoticeStatus = 'sent' | 'logged' | 'failed'

export type AdminReviewItem = {
  id: string
  booking_id: string | null
  rating: number
  comment: string | null
  created_at: string
  author: { id: string, name: string, email: string } | null
  provider: { user_id: string, provider_id: string | null, name: string } | null
  status: AdminReviewStatus
  hidden: { at: string, reason: AdminReviewHideReason, reason_label: string, note: string | null, by_name: string | null } | null
  restored: { at: string, reason: string, by_name: string | null } | null
  notice: { status: AdminReviewNoticeStatus, recorded_at: string } | null
}

export type AdminReviewPage = { items: AdminReviewItem[], page: number, page_size: number, total: number }

export type AdminReviewsQuery = {
  rating?: number | null
  provider?: string
  status?: AdminReviewStatus | null
  page?: number
  pageSize?: number
}

export const ADMIN_REVIEWS_PAGE_SIZE = 20

export async function listAdminReviews({ rating, provider, status, page = 1, pageSize = ADMIN_REVIEWS_PAGE_SIZE }: AdminReviewsQuery): Promise<AdminReviewPage> {
  const params: Record<string, string | number> = { page, page_size: pageSize }
  if (rating) params.rating = rating
  if (provider?.trim()) params.provider = provider.trim()
  if (status) params.status = status
  const response = await api.get('/admin/reviews', { params })
  return response.data.data
}

export type HideReviewResult = { notice_status: AdminReviewNoticeStatus, data: AdminReviewItem }

export async function hideAdminReview(reviewId: string, reason: AdminReviewHideReason, note?: string): Promise<HideReviewResult> {
  const body: { reason: AdminReviewHideReason, note?: string } = { reason }
  if (note?.trim()) body.note = note.trim()
  const response = await api.post(`/admin/reviews/${reviewId}/hide`, body)
  return { notice_status: response.data.notice_status, data: response.data.data }
}

export async function restoreAdminReview(reviewId: string, reason: string): Promise<AdminReviewItem> {
  const response = await api.post(`/admin/reviews/${reviewId}/restore`, { reason })
  return response.data.data
}
