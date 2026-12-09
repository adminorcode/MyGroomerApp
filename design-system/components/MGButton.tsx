import { ReactNode, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native'
import MGText from './MGText'
import { control, type MGControlSize } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'
import { isFocusVisible } from '../theme/focusVisible'

export type MGButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive'

export type MGButtonProps = Omit<PressableProps, 'children'> & {
  /** Texto do botão. No botão só com ícone vira o rótulo acessível. */
  label: string
  variant?: MGButtonVariant
  /** sm 32 · md 44 (padrão) · lg 48 visíveis. A área tocável fica ≥ 44 × 44 (D-03). */
  size?: MGControlSize
  loading?: boolean
  fullWidth?: boolean
  iconLeft?: ReactNode
  iconRight?: ReactNode
  /** Botão quadrado só com ícone (`iconLeft`); o `label` fica como rótulo acessível. */
  iconOnly?: boolean
}

// Foco visível no web: anel de 2 px em `focus.ring`, fora da caixa.
function focusRing(color: string): ViewStyle {
  return { outlineWidth: 2, outlineStyle: 'solid', outlineColor: color, outlineOffset: 2 } as unknown as ViewStyle
}

export default function MGButton({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = true,
  iconLeft,
  iconRight,
  iconOnly = false,
  style,
  onFocus,
  onBlur,
  ...props
}: MGButtonProps) {
  const { colors, space, elevation } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const blocked = disabled || loading
  // O navegador tira o foco de um botão que fica desabilitado sem disparar `blur`;
  // sem isto o anel ficava preso e vários botões mostravam foco ao mesmo tempo.
  useEffect(() => {
    if (blocked) setFocused(false)
  }, [blocked])
  const flat = typeof style === 'function' ? undefined : StyleSheet.flatten(style)
  // Telas legadas que pedem outra altura continuam valendo; o padrão vem do tamanho.
  const askedHeight = typeof flat?.height === 'number'
    ? flat.height
    : typeof flat?.minHeight === 'number'
      ? flat.minHeight
      : undefined
  const metrics = control[size]
  const box = askedHeight ?? metrics.height
  // Padding transparente completa a área de toque sem hitSlop.
  const touchPad = Math.max(0, Math.ceil((control.touch - box) / 2))
  // Altura e aparência pedidas pela tela vão para a caixa visível; o resto (layout) fica no alvo de toque.
  const {
    height: _h, minHeight: _mh, maxHeight: _xh,
    padding, paddingHorizontal, paddingLeft, paddingRight,
    backgroundColor, borderColor, borderWidth, borderRadius,
    ...outerStyle
  } = flat ?? {}
  const boxOverride: ViewStyle = Object.fromEntries(
    Object.entries({ padding, paddingHorizontal, paddingLeft, paddingRight, backgroundColor, borderColor, borderWidth, borderRadius })
      .filter(([, value]) => value !== undefined),
  )
  // CMP-03: só o primário em repouso recebe a sombra tingida; pressed e bloqueado ficam sem sombra.
  const shadowStyle: ViewStyle | null = variant === 'primary' && !blocked ? elevation.actionPrimary : null

  const contentColor = () => {
    if (blocked) return colors.state.disabledText
    if (variant === 'secondary' || variant === 'tertiary') return colors.action.link
    if (variant === 'destructive') return colors.feedback.error
    return colors.text.inverse
  }

  const variantStyle = (pressed: boolean): ViewStyle => {
    if (blocked) {
      // Revisão UI (027): link e contorno desabilitados não viram caixa cinza com borda.
      if (variant === 'tertiary') return { backgroundColor: 'transparent', borderWidth: 0 }
      if (variant === 'secondary') return { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border.subtle }
      return { backgroundColor: colors.state.disabledSurface, borderWidth: 0 }
    }

    switch (variant) {
      case 'secondary':
        return {
          backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
          borderWidth: 1,
          borderColor: colors.action.link,
        }
      case 'tertiary':
        return {
          backgroundColor: pressed ? colors.surface.canvas : 'transparent',
          borderWidth: 0,
        }
      case 'destructive':
        // R1: ação destrutiva não concorre com o CTA rosa; contorno e texto em erro.
        return {
          backgroundColor: pressed ? colors.feedback.errorSurface : 'transparent',
          borderWidth: 1,
          borderColor: colors.feedback.error,
        }
      case 'primary':
      default:
        return {
          backgroundColor: pressed ? colors.action.primaryPressed : colors.action.primary,
        }
    }
  }

  const color = contentColor()

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      aria-busy={loading}
      disabled={blocked}
      onFocus={(event) => {
        // Anel só no foco de teclado, como o MGChip (clique com o mouse não mostra o anel).
        setFocused(isFocusVisible(event))
        onFocus?.(event)
      }}
      onBlur={(event) => {
        setFocused(false)
        onBlur?.(event)
      }}
      style={[
        styles.touch,
        { paddingVertical: touchPad, minHeight: control.touch },
        iconOnly ? { minWidth: control.touch, alignItems: 'center' } : null,
        fullWidth && !iconOnly && styles.fullWidth,
        outerStyle as ViewStyle,
      ]}
      {...props}
    >
      {({ pressed }) => (
        <View
          testID={props.testID ? `${props.testID}-box` : undefined}
          style={[
            styles.box,
            {
              // Botão de texto cresce com a escala de fonte (200%) em vez de cortar o rótulo.
              height: iconOnly ? box : undefined,
              minHeight: box,
              maxHeight: iconOnly ? box : undefined,
              borderRadius: metrics.radius,
              paddingHorizontal: iconOnly ? 0 : size === 'sm' ? space[3] : space[4],
              width: iconOnly ? box : undefined,
              alignSelf: iconOnly ? 'center' : 'stretch',
            },
            variantStyle(pressed),
            !pressed && shadowStyle,
            boxOverride,
            focused && !blocked ? focusRing(colors.focus.ring) : null,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={color} size="small" />
          ) : iconOnly ? (
            iconLeft
          ) : (
            <View style={[styles.row, { columnGap: space[2] }]}>
              {iconLeft}
              <MGText variant={size === 'sm' ? 'label' : 'title'} style={{ color, flexShrink: 1, textAlign: 'center' }}>
                {label}
              </MGText>
              {iconRight}
            </View>
          )}
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  touch: {
    justifyContent: 'center',
  },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    flexShrink: 1,
  },
})
