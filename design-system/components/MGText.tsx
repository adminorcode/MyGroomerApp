import { ReactNode } from 'react'
import { Text, TextProps, StyleSheet } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'
import type { MGTextStyleName } from '../tokens'

/** Os nove estilos da v1.1 (plano 053, escopo 2). */
export type MGTextVariant = MGTextStyleName

export type MGTextColor = 'primary' | 'secondary' | 'inverse' | 'link' | 'support' | 'error' | 'success' | 'warning' | 'info'

type Props = Omit<TextProps, 'children'> & {
  children: ReactNode
  variant?: MGTextVariant
  color?: MGTextColor
  /** Só em `caption`: 600 em caixa alta (antigo eyebrow). */
  caps?: boolean
  /** Só em `numeric`: 40/44 (antigo priceLarge). */
  large?: boolean
}

export default function MGText({
  children,
  variant = 'body',
  color = 'primary',
  caps = false,
  large = false,
  style,
  ...props
}: Props) {
  const { colors, textStyles, textVariants, fonts } = useMGTheme()
  const base = textStyles[variant]
  const capsOn = caps && variant === 'caption'
  const largeOn = large && variant === 'numeric'
  const type = {
    ...base,
    ...(capsOn ? textVariants.captionCaps : null),
    ...(largeOn ? textVariants.numericLarge : null),
  }

  const colorMap: Record<MGTextColor, string> = {
    primary: colors.text.primary,
    secondary: colors.text.secondary,
    inverse: colors.text.inverse,
    link: colors.action.link,
    support: colors.support.default,
    error: colors.feedback.error,
    success: colors.feedback.success,
    warning: colors.feedback.warning,
    info: colors.feedback.info,
  }

  const family =
    type.face === 'display'
      ? fonts.display
      : type.fontWeight === '600'
        ? fonts.semibold
        : fonts.regular

  return (
    <Text
      {...props}
      style={[
        styles.base,
        {
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          fontFamily: family,
          // O arquivo já é o peso certo. font-weight numérico faria o navegador engrossar de novo.
          fontWeight: 'normal',
          color: colorMap[color],
          ...('letterSpacing' in type && type.letterSpacing !== undefined ? { letterSpacing: type.letterSpacing } : null),
          ...('textTransform' in type && type.textTransform ? { textTransform: type.textTransform } : null),
          ...('tabularNums' in type && type.tabularNums ? { fontVariant: ['tabular-nums' as const] } : null),
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}

const styles = StyleSheet.create({
  base: {},
})
