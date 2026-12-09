import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { CommonActions } from '@react-navigation/native'
import { fonts } from '../constants/theme'
import { textStyles } from '../design-system/tokens'
import { MGIcon, MGText } from '../design-system/components'
import { useMGTheme } from '../design-system/theme/useMGTheme'
import { BrandMark } from '../components/shared/AppHeader'
import { useAuthStore } from '../store/authStore'
import { SIDE_TAB_BAR_WIDTH, useWideNavigation } from './wideNavigation'
import { TAB_BAR_HEIGHT } from './tabBarOptions'
import TabIconPill from './TabIconPill'
import { adminSections } from './adminSections'
import { useAdminSignOut } from './adminSignOut'

type Route = BottomTabBarProps['state']['routes'][number]

/** Largura mínima de um item da barra inferior: o rótulo cabe inteiro; com muitas seções a barra rola. */
const BOTTOM_ITEM_MIN_WIDTH = 80
/** Quando as seções não cabem, a borda direita mostra parte do próximo item: sinal de que a barra rola. */
const BOTTOM_PEEK = 40

/**
 * Largura mínima dos itens da barra inferior. Se todos cabem, dividem a largura (`null`).
 * Se não, os itens inteiros visíveis repartem a largura menos `BOTTOM_PEEK`, e o seguinte aparece pela metade.
 */
export function bottomItemWidth(screenWidth: number, count: number) {
    if (count * BOTTOM_ITEM_MIN_WIDTH <= screenWidth) return null
    const whole = Math.max(1, Math.floor((screenWidth - BOTTOM_PEEK) / BOTTOM_ITEM_MIN_WIDTH))
    return (screenWidth - BOTTOM_PEEK) / whole
}

function sectionOf(route: Route) {
    return adminSections.find(section => section.key === route.name)
}

/**
 * Menu do admin (061, AC-02). A partir de 768 px (D-NAV-04, inclui a web ≥ 1024 px), coluna lateral fixa
 * com a marca, as seções e, no pé, a conta e "Sair". Abaixo disso, barra inferior rolável na horizontal:
 * cada item tem largura mínima e o rótulo nunca é cortado; com poucas seções os itens dividem a largura.
 * Contrato com os specs: `tablist` "Seções da área de admin" e um `tab` por seção, com o rótulo da seção.
 */
export default function AdminTabBar(props: BottomTabBarProps) {
    const wide = useWideNavigation()
    return wide ? <AdminSideBar {...props} /> : <AdminBottomBar {...props} />
}

function usePressRoute({ state, navigation }: BottomTabBarProps) {
    return (route: Route) => {
        const focused = state.routes[state.index]?.key === route.key
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
        if (!focused && !event.defaultPrevented) {
            navigation.dispatch({ ...CommonActions.navigate(route), target: state.key })
        }
    }
}

function AdminSideBar(props: BottomTabBarProps) {
    const { state, descriptors, insets } = props
    const { colors, space } = useMGTheme()
    const user = useAuthStore(store => store.user)
    const signOut = useAdminSignOut()
    const press = usePressRoute(props)

    return (
        <View
            testID="admin-side-nav"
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
            <View style={{ paddingHorizontal: space[2], paddingBottom: space[1] }}>
                <BrandMark />
            </View>
            <MGText variant="caption" caps color="secondary" style={{ paddingHorizontal: space[2], paddingBottom: space[4] }}>
                Área de admin
            </MGText>
            <View role="tablist" aria-label="Seções da área de admin" style={{ gap: space[1] }}>
                {state.routes.map((route, index) => {
                    const section = sectionOf(route)
                    const focused = index === state.index
                    const label = section?.label ?? descriptors[route.key].options.title ?? route.name
                    const color = focused ? colors.action.link : colors.text.secondary
                    return (
                        <Pressable
                            key={route.key}
                            testID={section ? `${section.testID}-nav` : undefined}
                            onPress={() => press(route)}
                            role={Platform.select({ ios: 'button', default: 'tab' })}
                            aria-label={label}
                            aria-selected={focused}
                            style={({ pressed, hovered }: { pressed: boolean, hovered?: boolean }) => [
                                styles.sideItem,
                                { gap: space[3], paddingHorizontal: space[2], borderRadius: space[2] },
                                (pressed || hovered) && !focused ? { backgroundColor: colors.surface.canvas } : null,
                            ]}
                        >
                            <TabIconPill focused={focused}>
                                {section ? <MGIcon name={section.icon} size={20} color={color} /> : null}
                            </TabIconPill>
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.3}
                                style={[styles.sideLabel, { color, fontFamily: focused ? fonts.bold : fonts.semibold }]}
                            >
                                {label}
                            </Text>
                        </Pressable>
                    )
                })}
            </View>
            <View style={styles.spacer} />
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: space[3], gap: space[2] }}>
                <View testID="admin-account" style={{ paddingHorizontal: space[2], gap: space[0.5] }}>
                    <MGText variant="label" numberOfLines={1}>{user?.name ?? 'Administrador'}</MGText>
                    <MGText variant="caption" color="secondary" numberOfLines={1}>{user?.email}</MGText>
                </View>
                <Pressable
                    testID="admin-sign-out"
                    onPress={signOut}
                    role="button"
                    aria-label="Sair"
                    style={({ pressed, hovered }: { pressed: boolean, hovered?: boolean }) => [
                        styles.sideItem,
                        { gap: space[3], paddingHorizontal: space[2], borderRadius: space[2] },
                        pressed || hovered ? { backgroundColor: colors.surface.canvas } : null,
                    ]}
                >
                    <View style={styles.iconSlot}><MGIcon name="log-out" size={20} color={colors.action.link} /></View>
                    <Text style={[styles.sideLabel, { color: colors.action.link, fontFamily: fonts.bold }]}>Sair</Text>
                </Pressable>
            </View>
        </View>
    )
}

function AdminBottomBar(props: BottomTabBarProps) {
    const { state, descriptors, insets } = props
    const { colors, space } = useMGTheme()
    const { width } = useWindowDimensions()
    const press = usePressRoute(props)
    const itemWidth = bottomItemWidth(width, state.routes.length)

    return (
        <View
            testID="admin-bottom-nav"
            style={{
                backgroundColor: colors.surface.default,
                borderTopWidth: 1,
                borderTopColor: colors.border.subtle,
                paddingBottom: insets.bottom,
            }}
        >
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.bottomScroll}
            >
                <View role="tablist" aria-label="Seções da área de admin" style={styles.bottomList}>
                    {state.routes.map((route, index) => {
                        const section = sectionOf(route)
                        const focused = index === state.index
                        const label = section?.label ?? descriptors[route.key].options.title ?? route.name
                        const color = focused ? colors.action.link : colors.text.secondary
                        return (
                            <Pressable
                                key={route.key}
                                testID={section ? `${section.testID}-nav` : undefined}
                                onPress={() => press(route)}
                                role={Platform.select({ ios: 'button', default: 'tab' })}
                                aria-label={label}
                                aria-selected={focused}
                                style={[
                                    styles.bottomItem,
                                    { paddingHorizontal: space[2], gap: space[0.5] },
                                    itemWidth ? { minWidth: itemWidth, flexGrow: 0 } : null,
                                ]}
                            >
                                <TabIconPill focused={focused}>
                                    {section ? <MGIcon name={section.icon} size={20} color={color} /> : null}
                                </TabIconPill>
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={1}
                                    style={[styles.bottomLabel, { color, fontFamily: focused ? fonts.bold : fonts.semibold }]}
                                >
                                    {label}
                                </Text>
                            </Pressable>
                        )
                    })}
                </View>
            </ScrollView>
        </View>
    )
}

const styles = StyleSheet.create({
    column: {
        width: SIDE_TAB_BAR_WIDTH,
        height: '100%',
        borderRightWidth: 1,
    },
    spacer: { flex: 1 },
    // Mesma largura da pílula das seções: o ícone de "Sair" alinha com os ícones do menu.
    iconSlot: { width: 48, alignItems: 'center' },
    sideItem: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
    },
    sideLabel: {
        flexShrink: 1,
        fontSize: textStyles.label.fontSize,
        lineHeight: textStyles.label.lineHeight,
    },
    bottomScroll: { flexGrow: 1 },
    bottomList: { flexGrow: 1, flexDirection: 'row' },
    bottomItem: {
        flexGrow: 1,
        minWidth: BOTTOM_ITEM_MIN_WIDTH,
        height: TAB_BAR_HEIGHT,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bottomLabel: {
        fontSize: textStyles.caption.fontSize,
        lineHeight: textStyles.caption.lineHeight,
        textAlign: 'center',
    },
})

/** `tabBar` do Tab.Navigator: a biblioteca chama a função direto, então o componente (com hooks) entra como elemento. */
export function renderAdminTabBar(props: BottomTabBarProps) {
    return <AdminTabBar {...props} />
}
