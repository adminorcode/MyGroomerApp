import { ReactNode } from 'react'
import { Animated } from 'react-native'
import { palette, radius } from '../design-system/tokens'
import { useSelectionProgress } from '../design-system/theme/useSelectionProgress'

function transparent(hex: string) {
  const value = hex.replace('#', '')
  const red = parseInt(value.slice(0, 2), 16)
  const green = parseInt(value.slice(2, 4), 16)
  const blue = parseInt(value.slice(4, 6), 16)
  return `rgba(${red}, ${green}, ${blue}, 0)`
}

/**
 * v1.1 (plano 056): aba ativa com pílula 48 × 28 em `surface.band` atrás do ícone.
 * O fundo cruza em 150 ms. O ícone não escala.
 */
export default function TabIconPill({ focused, children }: { focused: boolean; children: ReactNode }) {
  const progress = useSelectionProgress(focused)
  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [transparent(palette.surface.band), palette.surface.band],
  })

  return (
    <Animated.View
      style={{
        width: 48,
        height: 28,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor,
      }}
    >
      {children}
    </Animated.View>
  )
}
