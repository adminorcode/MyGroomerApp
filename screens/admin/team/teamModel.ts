import { z } from 'zod'
import type { InviteNoticeStatus } from '../../../services/adminInvites.service'

/** Regras da seção Equipe e do link do convite (070). Mesmas da API (`admin-invites.schemas.ts`). */
export const INVITE_NAME_MAX = 160
export const INVITE_EMAIL_MAX = 254
export const INVITE_TTL_DAYS = 7

const emailFormat = z.email()

/** Máscara do e-mail na digitação: sem espaços e em minúsculas, como a API grava. */
export function maskInviteEmail(value: string) {
  return value.replace(/\s+/g, '').toLowerCase()
}

export function inviteEmailError(value: string): string | null {
  const email = maskInviteEmail(value)
  if (!email) return 'Informe o e-mail.'
  if (email.length > INVITE_EMAIL_MAX || !emailFormat.safeParse(email).success) return 'Informe um e-mail válido.'
  return null
}

export function inviteNameError(value: string): string | null {
  const name = value.trim()
  if (!name) return 'Informe o nome.'
  if (name.length > INVITE_NAME_MAX) return `O nome deve ter no máximo ${INVITE_NAME_MAX} caracteres.`
  return null
}

/** Mesma regra de senha do cadastro (`validators/auth.validator.ts`). */
export function passwordError(value: string): string | null {
  if (value.length < 8) return 'A senha deve ter pelo menos 8 caracteres'
  if (!/[A-Z]/.test(value)) return 'A senha deve ter pelo menos uma letra maiúscula'
  if (!/[a-z]/.test(value)) return 'A senha deve ter pelo menos uma letra minúscula'
  if (!/[0-9]/.test(value)) return 'A senha deve ter pelo menos um número'
  if (!/[^a-zA-Z0-9]/.test(value)) return 'A senha deve ter pelo menos um caractere especial'
  return null
}

export function noticeText(status: InviteNoticeStatus, email: string, action: 'sent' | 'resent') {
  const verb = action === 'sent' ? 'Convite enviado' : 'Convite reenviado'
  const suffix = action === 'resent' ? ' O link anterior não vale mais.' : ''
  if (status === 'failed') return `${verb === 'Convite enviado' ? 'Convite criado' : 'Convite renovado'} para ${email}, mas o e-mail não saiu. Use "Reenviar" para tentar de novo.${suffix}`
  if (status === 'logged') return `${verb} para ${email}: registrado sem envio (ambiente local). O link vale por ${INVITE_TTL_DAYS} dias.${suffix}`
  return `${verb} para ${email}. O link vale por ${INVITE_TTL_DAYS} dias.${suffix}`
}

/** Erro devolvido pela API para um campo (`errors: [{ field, message }]`). */
export function apiFieldError(error: unknown, field: string): string | null {
  const data = (error as { response?: { data?: { errors?: { field: string, message: string }[] } } })?.response?.data
  return data?.errors?.find(item => item.field === field)?.message ?? null
}
