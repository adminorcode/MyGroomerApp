import api from './api'
import type { User } from '../types/auth.types'

/** Contrato de `/admin/invites` e `/invites` (ticket 070). Detalhes em `Plans/060-admin-area/070-admin-invites/BACKEND.md`. */
export type InviteNoticeStatus = 'sent' | 'logged' | 'failed'

export type AdminTeamMember = { id: string, name: string, email: string, created_at: string | null }

export type PendingAdminInvite = {
  id: string
  name: string | null
  email: string
  source: 'admin' | 'bootstrap'
  created_at: string
  expires_at: string
  expired: boolean
  invited_by_name: string | null
}

export type AdminTeam = { admins: AdminTeamMember[], invites: PendingAdminInvite[] }

export type InviteActionResult = { notice_status: InviteNoticeStatus, invite: PendingAdminInvite }

export async function getAdminTeam(): Promise<AdminTeam> {
  const response = await api.get('/admin/invites')
  return response.data.data
}

export async function createAdminInvite(input: { name: string, email: string }): Promise<InviteActionResult> {
  const response = await api.post('/admin/invites', input)
  return { notice_status: response.data.notice_status, invite: response.data.data }
}

export async function resendAdminInvite(inviteId: string): Promise<InviteActionResult> {
  const response = await api.post(`/admin/invites/${inviteId}/resend`)
  return { notice_status: response.data.notice_status, invite: response.data.data }
}

export async function cancelAdminInvite(inviteId: string): Promise<void> {
  await api.post(`/admin/invites/${inviteId}/cancel`)
}

export type PublicInvite = { name: string | null, email: string, expires_at: string }

/** Link público (`/convite/:token`). O token vai no corpo, não na URL da API. */
export async function lookupInvite(token: string): Promise<PublicInvite> {
  const response = await api.post('/invites/lookup', { token })
  return response.data.data
}

export async function acceptInvite(input: { token: string, name: string, password: string }) {
  const response = await api.post('/invites/accept', input)
  return response.data as { token: string, user: User }
}
