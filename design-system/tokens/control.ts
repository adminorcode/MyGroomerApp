// My Groomer Design System v1.1 — escopo 5 do plano 053 (D-03).
// Altura visível separada da área de toque. A área efetiva fica ≥ 44 × 44 por padding
// transparente dentro do componente; hitSlop não é confiável no build web.
export const control = {
  sm: { height: 32, radius: 8 },
  md: { height: 44, radius: 10 },
  lg: { height: 48, radius: 12 },
  /** Lado mínimo da área tocável. */
  touch: 44,
  /** Distância mínima entre alvos vizinhos. */
  gap: 8,
} as const

export type MGControlSize = 'sm' | 'md' | 'lg'
