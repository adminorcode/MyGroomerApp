import { Text } from 'react-native'
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs'
import { fonts } from '../constants/theme'
import { palette, space, textStyles } from '../design-system/tokens'

/** Altura visível da barra de abas no canvas v1.1 (plano 056). */
export const TAB_BAR_HEIGHT = 68

/**
 * v1.1 (plano 056): barra de abas branca com borda superior `border.subtle`, sem raio.
 * Aba ativa em `action.link` (700) com pílula `surface.band`; inativa em `text.secondary` (600).
 */
export function tabBarScreenOptions(bottomInset: number, wide = false): BottomTabNavigationOptions {
    return {
        headerShown: false,
        // D-NAV-04: a partir de 768 px as abas viram coluna lateral (AppTabBar).
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarActiveTintColor: palette.action.link,
        tabBarInactiveTintColor: palette.text.secondary,
        tabBarStyle: {
            backgroundColor: palette.surface.default,
            borderTopWidth: 1,
            borderTopColor: palette.border.subtle,
            height: TAB_BAR_HEIGHT + bottomInset,
            paddingTop: space[1.5],
            paddingBottom: Math.max(bottomInset, space[1.5]),
        },
        // Pílula 48 × 28 + 2 de respiro + rótulo 16: cabe em 68 sem cortar. Rótulo sempre abaixo, também no desktop.
        tabBarLabelPosition: 'below-icon',
        tabBarIconStyle: { width: 48, height: 28, marginBottom: space[0.5] },
        tabBarItemStyle: { justifyContent: 'center' },
    }
}

/**
 * Rótulo da aba: 12/16, 700 quando ativa e 600 quando não.
 * `compact` (abaixo de 360 pt) desce para 10/16, como na barra do profissional, para "Agendamentos" caber inteiro.
 */
export function tabLabel(text: string, compact = false) {
    return function TabLabel({ focused, color }: { focused: boolean, color: string }) {
        return (
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1}
                style={{
                    color,
                    fontFamily: focused ? fonts.bold : fonts.semibold,
                    fontSize: compact ? 10 : textStyles.caption.fontSize,
                    lineHeight: textStyles.caption.lineHeight,
                    textAlign: 'center',
                }}
            >
                {text}
            </Text>
        )
    }
}
