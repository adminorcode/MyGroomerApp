// My Groomer Design System v1.1 — escopo 2 do plano 053 (D-02).
// Nunito 800 em display, títulos, preço e logotipo. Nunito Sans no resto. Sem Outfit.

type TypeStyle = {
  fontSize: number
  lineHeight: number
  fontWeight: '400' | '600' | '800'
  /** `display` = Nunito 800; `text` = Nunito Sans. */
  face: 'display' | 'text'
  letterSpacing?: number
  textTransform?: 'uppercase'
  tabularNums?: boolean
}

function style(face: TypeStyle['face'], fontSize: number, lineHeight: number, fontWeight: TypeStyle['fontWeight'], extra: Partial<TypeStyle> = {}): TypeStyle {
  return { face, fontSize, lineHeight, fontWeight, ...extra }
}

export const textStyles = {
  display: style('display', 32, 36, '800', { letterSpacing: -0.4 }),
  heading: style('display', 24, 32, '800', { letterSpacing: -0.2 }),
  subheading: style('display', 20, 28, '800'),
  title: style('text', 16, 24, '600'),
  body: style('text', 16, 24, '400'),
  bodySmall: style('text', 14, 20, '400'),
  label: style('text', 14, 20, '600'),
  caption: style('text', 12, 16, '400'),
  numeric: style('display', 28, 32, '800', { letterSpacing: -0.2, tabularNums: true }),
} as const

/** Variantes dos estilos acima, não estilos novos. */
export const textVariants = {
  /** caption 600 em caixa alta (antigo eyebrow). */
  captionCaps: { fontWeight: '600', letterSpacing: 0.56, textTransform: 'uppercase' },
  /** numeric 40/44 (antigo priceLarge). */
  numericLarge: { fontSize: 40, lineHeight: 44, letterSpacing: -0.4 },
} as const

export type MGTextStyleName = keyof typeof textStyles
