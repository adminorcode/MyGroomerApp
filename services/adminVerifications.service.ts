import api from './api'

/** Ticket 062 (épico 060): fila de validação de cadastros, rotas `/admin/provider-verifications`. */
export type AdminVerificationStatus = 'pending' | 'approved' | 'changes_requested'

export type AdminVerificationItem = {
  id: string
  provider_id: string
  provider_name: string
  provider_email: string
  status: AdminVerificationStatus
  submitted_at: string
  submitted_by: string | null
  decided_at: string | null
  decided_by: string | null
  decided_by_name: string | null
  reason: string | null
  notice_status: string | null
  notice_recorded_at: string | null
  professional_types: string[]
  gallery_photo_count: number
  has_identity_document: boolean
}

export type AdminAttachment = {
  id: string
  name: string
  mime_type: string
  size: number
  kind: 'evidence' | 'identity_document'
  created_at: string
}

export type AdminVerificationDetail = {
  request: AdminVerificationItem
  registration: {
    name: string
    email: string
    phone_number: string
    document: string
    experience: string
    certifications: string
    status: 'draft' | 'completed' | 'not_started'
    updated_at: string | null
    professional_types: string[]
  }
  identity_document: AdminAttachment | null
  evidence: AdminAttachment[]
  gallery: { id: string }[]
  gallery_photo_count: number
  history: AdminVerificationItem[]
}

export const VERIFICATION_REASON_MAX = 500

/** Pedidos em análise, do mais antigo para o mais novo (a API ordena). */
export const getPendingVerifications = async (): Promise<AdminVerificationItem[]> => getVerifications('pending')

/** 072: pedidos por situação. Em análise, do mais antigo; decididos, do mais recente (a API ordena). */
export const getVerifications = async (status: AdminVerificationStatus): Promise<AdminVerificationItem[]> =>
  (await api.get('/admin/provider-verifications', { params: { status } })).data.data

export const getVerificationDetail = async (requestId: string): Promise<AdminVerificationDetail> =>
  (await api.get(`/admin/provider-verifications/${requestId}`)).data.data

export const approveVerification = async (requestId: string): Promise<AdminVerificationItem> =>
  (await api.post(`/admin/provider-verifications/${requestId}/approve`)).data.data

export const returnVerification = async (requestId: string, reason: string): Promise<AdminVerificationItem> =>
  (await api.post(`/admin/provider-verifications/${requestId}/return`, { reason })).data.data

/** Caminhos de imagem para `useAuthorizedImage` (a API exige o token). */
export const verificationAttachmentPath = (requestId: string, attachmentId: string) =>
  `/admin/provider-verifications/${requestId}/attachments/${attachmentId}`
export const verificationGalleryPath = (requestId: string, photoId: string) =>
  `/admin/provider-verifications/${requestId}/gallery/${photoId}`
