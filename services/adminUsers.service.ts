import api from './api'

/** Contrato de `/admin/users` (ticket 065). Detalhes em `Plans/060-admin-area/065-admin-users/BACKEND.md`. */
export type AdminUserRole = 'customer' | 'provider'
export type AdminVerificationStatus = 'not_submitted' | 'pending' | 'approved' | 'changes_requested'
export type AdminNoticeStatus = 'sent' | 'logged' | 'failed'

export type AdminUserListItem = {
  id: string
  name: string
  email: string
  role: AdminUserRole
  created_at: string
  suspended_at: string | null
  provider: { id: string, is_verified: boolean, verification_status: AdminVerificationStatus } | null
}

export type AdminUserPage = { items: AdminUserListItem[], page: number, page_size: number, total: number }

export type AdminUserHistoryItem = {
  id: string
  actor_id: string | null
  actor_name: string
  action: string
  target_type: string
  target_id: string
  reason: string | null
  changes: Record<string, unknown> | null
  kind: 'write' | 'read'
  created_at: string
}

export type AdminUserRoutineDay = {
  weekday: number
  start_minute: number
  end_minute: number
  break_start_minute: number | null
  break_end_minute: number | null
}

export type AdminUserDetail = {
  id: string
  name: string
  email: string
  phone_number: string | null
  address: string | null
  role: AdminUserRole
  created_at: string
  email_verified_at: string | null
  suspension: { suspended_at: string, reason: string, suspended_by: string | null, suspended_by_name: string | null } | null
  last_notice: { status: AdminNoticeStatus, recorded_at: string } | null
  pets: { id: string, name: string, species: string, breed: string, size: string | null, age_years: number }[] | null
  provider: {
    id: string
    is_verified: boolean
    verification_status: AdminVerificationStatus
    professional_types: string[]
    services: { id: string, name: string, price: number | null, is_active: boolean }[]
    area: { base_address: string | null, radius_enabled: boolean, radius_km: number | null }
    routine: AdminUserRoutineDay[]
  } | null
  booking_counts: Record<string, number>
  open_bookings: {
    id: string
    status: string
    scheduled_at: string | null
    service_name: string | null
    counterpart_name: string | null
    pet_name: string | null
  }[]
  history: AdminUserHistoryItem[]
}

export type AdminUserSituation = 'active' | 'suspended'
export type AdminUsersQuery = { q?: string, role?: AdminUserRole | null, status?: AdminUserSituation | null, page?: number, pageSize?: number }

export const ADMIN_USERS_PAGE_SIZE = 20

export async function listAdminUsers({ q, role, status, page = 1, pageSize = ADMIN_USERS_PAGE_SIZE }: AdminUsersQuery): Promise<AdminUserPage> {
  const params: Record<string, string | number> = { page, page_size: pageSize }
  if (q?.trim()) params.q = q.trim()
  if (role) params.role = role
  if (status) params.status = status
  const response = await api.get('/admin/users', { params })
  return response.data.data
}

export async function getAdminUser(userId: string): Promise<AdminUserDetail> {
  const response = await api.get(`/admin/users/${userId}`)
  return response.data.data
}

export type AccountActionResult = { notice_status: AdminNoticeStatus, data: AdminUserDetail }

export async function suspendAdminUser(userId: string, reason: string): Promise<AccountActionResult> {
  const response = await api.post(`/admin/users/${userId}/suspend`, { reason })
  return { notice_status: response.data.notice_status, data: response.data.data }
}

export async function reactivateAdminUser(userId: string, reason: string): Promise<AccountActionResult> {
  const response = await api.post(`/admin/users/${userId}/reactivate`, { reason })
  return { notice_status: response.data.notice_status, data: response.data.data }
}

/** Edição pelo admin (075). Só os campos enviados mudam; `reason` é obrigatório. */
export type AdminUserUpdateInput = {
  name?: string
  email?: string
  phone_number?: string | null
  address?: string | null
  role?: AdminUserRole
  reason: string
}

export type AdminUserUpdateResult = { changed: string[], data: AdminUserDetail }

export async function updateAdminUser(userId: string, input: AdminUserUpdateInput): Promise<AdminUserUpdateResult> {
  const response = await api.patch(`/admin/users/${userId}`, input)
  return { changed: response.data.changed ?? [], data: response.data.data }
}
