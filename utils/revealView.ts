import { Platform, View } from 'react-native'

type NativeScroller = {
  scrollTo: (options: { x?: number, y: number, animated?: boolean }) => void
  getInnerViewRef?: () => unknown
  getScrollResponder?: () => unknown
}

/**
 * Rola até um bloco que não recebe foco (grupo de opções, caixa de consentimento).
 * `scroll` aceita o ScrollView ou o KeyboardAwareScrollView da tela.
 */
export function revealView(view: View | null, scroll: unknown, offset = 16) {
  if (!view) return
  if (Platform.OS === 'web') {
    // No RN-Web o ref da View é o elemento do DOM.
    (view as unknown as { scrollIntoView?: (options: object) => void }).scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    return
  }
  const outer = scroll as Partial<NativeScroller> | null
  // KeyboardAwareScrollView expõe o ScrollView por getScrollResponder.
  const scroller = (outer?.getScrollResponder?.() ?? outer) as Partial<NativeScroller> | null
  const content = scroller?.getInnerViewRef?.()
  if (!scroller?.scrollTo || !content) return
  view.measureLayout(
    content as Parameters<View['measureLayout']>[0],
    (_x, y) => scroller.scrollTo?.({ y: Math.max(0, y - offset), animated: true }),
    () => {},
  )
}
