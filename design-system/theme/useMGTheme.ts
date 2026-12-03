import { fonts } from '../../constants/theme'
import { control, elevation, motion, palette, radius, space, textStyles, textVariants } from '../tokens'

/**
 * Tokens semânticos v1.1 para os componentes MG e as telas.
 * Só tema claro: o produto não oferece modo noturno.
 */
export function useMGTheme() {
  return {
    isDark: false as const,
    colors: palette,
    space,
    radius,
    control,
    textStyles,
    textVariants,
    fonts,
    elevation,
    motion,
  }
}

export type MGTheme = ReturnType<typeof useMGTheme>
