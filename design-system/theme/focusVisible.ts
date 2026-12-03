/**
 * Anel de foco só para navegação por teclado (`:focus-visible`), não no clique.
 * Fora do web, qualquer foco conta como visível.
 */
export function isFocusVisible(event: unknown): boolean {
  const target = (event as { nativeEvent?: { target?: { matches?: (selector: string) => boolean } } })?.nativeEvent?.target
  if (!target || typeof target.matches !== 'function') return true
  try {
    return target.matches(':focus-visible')
  } catch {
    return true
  }
}
