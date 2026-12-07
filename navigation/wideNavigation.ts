import { useWindowDimensions } from 'react-native'

/** D-NAV-04: a partir desta largura as abas viram coluna lateral e a barra de marca sai do topo. */
export const WIDE_NAVIGATION_MIN_WIDTH = 768

/** Largura da coluna lateral de abas em telas largas. */
export const SIDE_TAB_BAR_WIDTH = 240

export function useWideNavigation() {
    const { width } = useWindowDimensions()
    return width >= WIDE_NAVIGATION_MIN_WIDTH
}
