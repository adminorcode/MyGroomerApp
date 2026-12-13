// Tokens do design system para specs e2e. Importa os mesmos arquivos do app
// (Node 24 lê .ts com type stripping), então uma troca de paleta não exige
// reescrever specs. Use `color.action.primary` (rgb computado) em vez de literal.
import { palette } from '../design-system/tokens/colors.ts'
import { radius } from '../design-system/tokens/radius.ts'
import { control } from '../design-system/tokens/control.ts'

/** '#C42D6F' → 'rgb(196, 45, 111)', o formato de getComputedStyle. */
export function rgb(hex) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

function mapColors(node) {
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [
    key,
    typeof value === 'string' && value.startsWith('#') ? rgb(value) : typeof value === 'object' ? mapColors(value) : value,
  ]))
}

/** Hex dos tokens, como no código do app. */
export const hex = palette
/** Mesmos tokens em `rgb(r, g, b)`, para comparar com estilo computado. */
export const color = mapColors(palette)
export { radius, control }
/** Famílias carregadas no web (Nunito 800 em títulos; Nunito Sans no resto). */
export const font = {
  display: 'Nunito-ExtraBold',
  regular: 'NunitoSans-Regular',
  semibold: 'NunitoSans-SemiBold',
  italic: 'NunitoSans-Italic',
  extrabold: 'NunitoSans-ExtraBold',
}
