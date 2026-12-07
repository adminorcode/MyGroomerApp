import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { CommonActions } from '@react-navigation/native'
import { fonts } from '../constants/theme'
import { textStyles } from '../design-system/tokens'
import { useMGTheme } from '../design-system/theme/useMGTheme'
import { BrandMark } from '../components/shared/AppHeader'
import { SIDE_TAB_BAR_WIDTH, useWideNavigation } from './wideNavigation'

/** Aba que vai para o pé da coluna lateral (D-NAV-04). */
const FOOT_ROUTE = 'ProfileTab'

type Route = BottomTabBarProps['state']['routes'][number]

/**
 * D-NAV-04: abaixo de 768 px, a barra inferior padrão. A partir de 768 px, coluna lateral fixa
 * à esquerda com a marca no topo, as mesmas abas (mesma ordem, ícone, rótulo e selo) e a Conta no pé.
 * Contrato com os specs: a lista tem papel `tablist` e cada item papel `tab` com o nome da aba.
 */
export default function AppTabBar(props: BottomTabBarProps) {
    const wide = useWideNavigation()
    if (!wide) return <BottomTabBar {...props} />
    return <SideTabBar {...props} />
}

function SideTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
    const { colors, space } = useMGTheme()

    const item = (route: Route) => {
        const index = state.routes.findIndex(r => r.key === route.key)
        const focused = index === state.index
        const { options } = descriptors[route.key]
        const label = options.tabBarAccessibilityLabel ?? options.title ?? route.name
        const color = focused ? colors.action.link : colors.text.secondary

        const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
            if (!focused && !event.defaultPrevented) {
                navigation.dispatch({ ...CommonActions.navigate(route), target: state.key })
            }
        }

        return (
            <Pressable
                key={route.key}
                testID={`side-tab-${route.name}`}
                onPress={onPress}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                role={Platform.select({ ios: 'button', default: 'tab' })}
                aria-label={label}
                aria-selected={focused}
                style={({ pressed, hovered }: { pressed: boolean, hovered?: boolean }) => [
                    styles.item,
                    { gap: space[3], paddingHorizontal: space[2], borderRadius: space[2] },
                    (pressed || hovered) && !focused ? { backgroundColor: colors.surface.canvas } : null,
                ]}
            >
                {options.tabBarIcon?.({ focused, color, size: 20 })}
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[styles.label, { color, fontFamily: focused ? fonts.bold : fonts.semibold }]}
                >
                    {label}
                </Text>
            </Pressable>
        )
    }

    const main = state.routes.filter(route => route.name !== FOOT_ROUTE)
    const foot = state.routes.find(route => route.name === FOOT_ROUTE)

    return (
        <View
            testID="side-tab-bar"
            style={[
                styles.column,
                {
                    backgroundColor: colors.surface.default,
                    borderRightColor: colors.border.subtle,
                    paddingTop: space[4],
                    paddingBottom: space[4] + insets.bottom,
                    paddingLeft: space[3] + insets.left,
                    paddingRight: space[3],
                },
            ]}
        >
            <View style={{ paddingHorizontal: space[2], paddingBottom: space[5] }}>
                <BrandMark />
            </View>
            <View role="tablist" aria-label="Navegação principal" style={[styles.list, { gap: space[1] }]}>
                {main.map(item)}
                <View style={styles.spacer} />
                {foot ? (
                    <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: space[2] }}>
                        {item(foot)}
                    </View>
                ) : null}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    column: {
        width: SIDE_TAB_BAR_WIDTH,
        height: '100%',
        borderRightWidth: 1,
    },
    list: { flex: 1 },
    spacer: { flex: 1 },
    item: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
    },
    label: {
        flexShrink: 1,
        fontSize: textStyles.label.fontSize,
        lineHeight: textStyles.label.lineHeight,
    },
})

/** `tabBar` do Tab.Navigator: a biblioteca chama a função direto, então o componente (com hooks) entra como elemento. */
export function renderAppTabBar(props: BottomTabBarProps) {
    return <AppTabBar {...props} />
}
