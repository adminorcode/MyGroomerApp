// Plano 057, AC-mascara: máscaras de dinheiro e hora das telas de configuração.
// O rascunho guarda o valor no formato que `parseMoney` valida ("60,00"); a tela
// mostra "R$ 60,00". A validação continua a mesma da API (maior que zero, até
// duas casas, teto de 100.000).

const MAX_MONEY_DIGITS = 9 // até 9.999.999,99 visível; acima de 100.000 a validação recusa.

const brl = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Digitação de dinheiro em centavos: cada dígito entra pela direita. Devolve o valor do rascunho. */
export function moneyDraftFromTyping(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_MONEY_DIGITS)
  if (!digits) return ''
  const cents = Number(digits)
  return (cents / 100).toFixed(2).replace('.', ',')
}

/**
 * Edição sobre o valor anterior: apagar só um separador ("," ou ".") apaga também
 * o último dígito, para o Backspace nunca parecer travado.
 */
export function moneyDraftFromEdit(previousDraft: string, text: string): string {
  const shown = moneyDisplay(previousDraft)
  const before = shown.replace(/\D/g, '')
  const after = text.replace(/\D/g, '')
  if (shown && text.length < shown.length && after === before) {
    return moneyDraftFromTyping(after.slice(0, -1))
  }
  return moneyDraftFromTyping(text)
}

/** Valor do rascunho ("60,00" ou "60") para o campo mascarado ("R$ 60,00"). */
export function moneyDisplay(draft: string): string {
  const trimmed = draft.trim()
  if (!trimmed) return ''
  const value = Number(trimmed.replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(value)) return trimmed
  return `R$ ${brl.format(value)}`
}

/** Hora HH:MM: só dígitos, dois pontos depois da hora. Colar "08:00" não duplica o separador. */
export function maskClock(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Mesma regra do `weekdaySchema` da API: HH:MM de 00:00 a 23:59. */
export function isClock(value: string | undefined | null): boolean {
  return !!value && CLOCK.test(value.trim())
}
