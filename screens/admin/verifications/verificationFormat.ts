import type { AdminVerificationStatus } from '../../../services/adminVerifications.service'
import type { MGBadgeTone } from '../../../design-system/components'

/** Ticket 062: textos e formatos da fila "Cadastros". */
export function formatSubmittedAt(value: string | null | undefined) {
    if (!value) return '—'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '—'
    const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    return `${day} às ${time}`
}

export function photoCountLabel(count: number) {
    if (count === 0) return 'Nenhuma foto de trabalhos'
    return count === 1 ? '1 foto de trabalhos' : `${count} fotos de trabalhos`
}

export const STATUS_LABEL: Record<AdminVerificationStatus, { label: string; tone: MGBadgeTone }> = {
    pending: { label: 'Em análise', tone: 'pending' },
    approved: { label: 'Aprovado', tone: 'success' },
    changes_requested: { label: 'Devolvido', tone: 'warning' },
}

export function formatBytes(size: number) {
    if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024)).toLocaleString('pt-BR')} KB`
    return `${(size / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}
