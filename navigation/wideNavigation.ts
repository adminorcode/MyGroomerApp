import { useWindowDimensions } from 'react-native'

/** D-NAV-04: a partir desta largura as abas viram coluna lateral e a barra de marca sai do topo. */
export const WIDE_NAVIGATION_MIN_WIDTH = 768

/** Largura da coluna lateral de abas em telas largas. */
export const SIDE_TAB_BAR_WIDTH = 240

/** 071: a partir desta largura as listas do admin viram tabela (abaixo, cartões). */
export const DESKTOP_MIN_WIDTH = 1024

export function useDesktopLayout() {
    const { width } = useWindowDimensions()
    return width >= DESKTOP_MIN_WIDTH
}

export function useWideNavigation() {
    const { width } = useWindowDimensions()
    return width >= WIDE_NAVIGATION_MIN_WIDTH
}
