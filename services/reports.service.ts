import api from './api'
import type { PublicPhotoInput } from '../types/provider.types'
import type { AdminNoticeStatus, AdminUserHistoryItem } from './adminUsers.service'

/** Contrato de `/reports` e `/admin/reports` (ticket 067). Detalhes em `Plans/060-admin-area/067-abuse-reports/BACKEND.md`. */
export type ReportCategory = 'mistreatment' | 'safety' | 'conduct' | 'other'
export type ReportStatus = 'open' | 'archived' | 'concluded'
export type ReportTargetType = 'booking' | 'account'
export type ReportPartyRole = 'customer' | 'provider' | 'admin'

export type CreateReportInput = {
  target_type: ReportTargetType
  booking_id?: string
  provider_id?: string
  category: ReportCategory
  description: string
  photos: PublicPhotoInput[]
}

export type CreatedReport = { id: string, created_at: string }

/** Envia a denúncia. Resposta só com a confirmação (sem prazo) e o id. */
export async function createReport(input: CreateReportInput): Promise<{ message: string, data: CreatedReport }> {
  // Fotos de até 10 MB cada: mais tempo que o padrão do cliente.
  const response = await api.post('/reports', input, { timeout: 60000 })
  return { message: response.data.message, data: response.data.data }
}

export type AdminReportParty = { id: string, name: string, role: ReportPartyRole }

export type AdminReportListItem = {
  id: string
  category: ReportCategory
  status: ReportStatus
  target_type: ReportTargetType
  created_at: string
  decided_at: string | null
  photo_count: number
  reporter: AdminReportParty
  reported: AdminReportParty & { suspended_at: string | null }
  booking: { id: string, scheduled_at: string | null, service_name: string | null } | null
}

export type AdminReportPage = {
  items: AdminReportListItem[]
  page: number
  page_size: number
  total: number
  counts: Record<ReportStatus, number>
}

export type AdminReportDetail = Omit<AdminReportListItem, 'reporter' | 'reported' | 'booking'> & {
  description: string
  decision: { status: ReportStatus, reason: string, decided_at: string, decided_by_name: string | null } | null
  photos: { id: string, position: number, mime_type: string, size_bytes: number }[]
  reporter: AdminReportParty & { email: string }
  reported: AdminReportParty & { email: string, suspended_at: string | null, suspension_reason: string | null, reports_against: number }
  booking: {
    id: string
    scheduled_at: string | null
    service_name: string | null
    status: string | null
    customer_name: string | null
    provider_name: string | null
    pet_name: string | null
  } | null
  history: AdminUserHistoryItem[]
}

export const ADMIN_REPORTS_PAGE_SIZE = 20

/** 072: busca por nome de quem denunciou ou de quem foi denunciado, e categoria. */
export type AdminReportsFilters = { q?: string, category?: ReportCategory | null }

export async function listAdminReports(status: ReportStatus, page = 1, filters: AdminReportsFilters = {}): Promise<AdminReportPage> {
  const params: Record<string, string | number> = { status, page, page_size: ADMIN_REPORTS_PAGE_SIZE }
  if (filters.q?.trim()) params.q = filters.q.trim()
  if (filters.category) params.category = filters.category
  const response = await api.get('/admin/reports', { params })
  return response.data.data
}

export async function getAdminReport(reportId: string): Promise<AdminReportDetail> {
  const response = await api.get(`/admin/reports/${reportId}`)
  return response.data.data
}

export const adminReportPhotoPath = (reportId: string, photoId: string) => `/admin/reports/${reportId}/photos/${photoId}`

export type ReportDecision = 'archive' | 'conclude' | 'suspend'
export type ReportDecisionResult = { data: AdminReportDetail, notice_status?: AdminNoticeStatus }

export async function decideAdminReport(reportId: string, decision: ReportDecision, reason: string): Promise<ReportDecisionResult> {
  const response = await api.post(`/admin/reports/${reportId}/${decision}`, { reason })
  return { data: response.data.data, notice_status: response.data.notice_status }
}
