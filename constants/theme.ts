import { control, palette, radius, space, textStyles } from '../design-system/tokens'

export { control, palette, radius, space, textStyles }
export { elevation } from '../design-system/tokens'

// Design System v1.1 (plano 053): as cores vêm só de `palette` via useMGTheme.
// A antiga camada plana de cores saiu; cada tela lê o papel semântico.

export const fonts = {
    regular: 'NunitoSans-Regular',
    medium: 'NunitoSans-Medium',
    semibold: 'NunitoSans-SemiBold',
    bold: 'NunitoSans-Bold',
    /** Nunito Sans 400 itálico: textos de apoio em itálico (plano 059). */
    italic: 'NunitoSans-Italic',
    /** Nunito Sans 800: opção selecionada (D-04). */
    extrabold: 'NunitoSans-ExtraBold',
    /** Nunito 800: display, títulos, preço e logotipo (D-02). */
    display: 'Nunito-ExtraBold',
}

export const typography = {
    sizes: {
        xs: textStyles.caption.fontSize,
        sm: textStyles.bodySmall.fontSize,
        md: textStyles.body.fontSize,
        lg: textStyles.subheading.fontSize,
        xl: textStyles.numeric.fontSize,
        xxl: textStyles.display.fontSize,
    },
    weights: {
        regular: '400' as const,
        medium: '500' as const,
        semibold: '600' as const,
        bold: '700' as const,
    },
}

export const layout = {
    contentMaxWidth: 720,
    /** 071: telas de painel (área de admin) no computador usam esta largura máxima. */
    adminMaxWidth: 1440,
    formMaxWidth: 480,
    tabBarHeight: 72,
    screenPadding: space[4],
    screenPaddingOnboarding: space[5],
}
