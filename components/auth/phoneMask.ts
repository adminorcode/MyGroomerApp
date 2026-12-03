// Plano 055 (AC-mascara): telefone brasileiro com DDD, "(11) 91234-5678".
// A tela guarda só os dígitos locais (até 11) e converte para E.164 (+55…) no envio.

/** Dígitos locais (DDD + número). Um +55 colado ou vindo da API é retirado. */
export function phoneDigits(value: string, { stripCountry = true } = {}) {
  let digits = value.replace(/\D/g, '')
  if (stripCountry && digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2)
  return digits.slice(0, 11)
}

export function formatPhone(value: string) {
  const digits = phoneDigits(value)
  if (!digits) return ''
  const ddd = digits.slice(0, 2)
  const rest = digits.slice(2)
  if (!rest) return digits.length < 2 ? `(${ddd}` : `(${ddd}) `.trimEnd()
  // Fixo (8 dígitos) em 4-4; celular (9 dígitos) em 5-4.
  const split = rest.length > 8 ? 5 : 4
  const head = rest.slice(0, split)
  const tail = rest.slice(split)
  return `(${ddd}) ${head}${tail ? `-${tail}` : ''}`
}

/** E.164 com +55, ou vazio. */
export function phoneToE164(value: string) {
  const digits = phoneDigits(value)
  return digits ? `+55${digits}` : ''
}

/** Celular ou fixo brasileiro completo, a mesma regra do cadastro profissional. */
export function isValidBrazilPhone(value: string) {
  return /^\+55[1-9]{2}(?:[2-5]\d{7}|9\d{8})$/.test(phoneToE164(value))
}

/**
 * Mantém o cursor no dígito editado e faz Backspace/Delete sobre um separador apagar o
 * dígito vizinho. Mesmo algoritmo do CPF/CNPJ (`screens/provider/documentMask.ts`).
 */
export function editPhone(previous: string, next: string, forwardDelete = false) {
  let prefix = 0
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++
  let suffix = 0
  while (suffix < previous.length - prefix && suffix < next.length - prefix && previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix++
  // Só um valor colado do zero (ou com +) perde o código do país; ao digitar, o 12º dígito é ignorado.
  const grew = next.replace(/\D/g, '').length - previous.replace(/\D/g, '').length
  const pasted = !phoneDigits(previous) || next.trim().startsWith('+') || grew > 1
  let digits = phoneDigits(next, { stripCountry: pasted })
  let digitPosition = Math.min(phoneDigits(next.slice(0, next.length - suffix), { stripCountry: false }).length, digits.length)
  // Só separadores sumiram (Backspace/Delete sobre parêntese, espaço ou hífen): apaga o dígito vizinho.
  if (next.length < previous.length && next.replace(/\D/g, '') === previous.replace(/\D/g, '')) {
    const before = phoneDigits(previous.slice(0, prefix), { stripCountry: false }).length
    const index = Math.max(0, before - (forwardDelete ? 0 : 1))
    digits = digits.slice(0, index) + digits.slice(index + 1)
    digitPosition = index
  }
  const formatted = formatPhone(digits)
  const target = Math.min(digitPosition, digits.length)
  let caret = 0
  let seen = 0
  while (caret < formatted.length && seen < target) {
    if (/\d/.test(formatted[caret])) seen++
    caret++
  }
  return { digits, caret }
}
