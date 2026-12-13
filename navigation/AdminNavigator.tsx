import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { StyleSheet, View } from 'react-native'
import { BrandMark } from '../components/shared/AppHeader'
import { layout } from '../constants/theme'
import { MGButton, MGIcon } from '../design-system/components'
import { useMGTheme } from '../design-system/theme/useMGTheme'
import { adminSections } from './adminSections'
import { useAdminSignOut } from './adminSignOut'
import { renderAdminTabBar } from './AdminTabBar'
import { AdminTabParamList } from './types'
import { useWideNavigation } from './wideNavigation'

const Tab = createBottomTabNavigator<AdminTabParamList>()

/**
 * Área de admin (épico 060, ticket 061). Só é montada para `user.role === 'admin'` (D02).
 * As seções vêm de `adminSections`; esta casca não muda quando um ticket acrescenta a sua.
 * Celular: barra de marca com "Sair" no topo e barra de seções rolável embaixo.
 * A partir de 768 px: coluna lateral fixa (marca, seções, conta e "Sair").
 */
export default function AdminNavigator() {
    const wide = useWideNavigation()
    const { colors } = useMGTheme()

    return (
        <View testID="admin-area" style={[styles.root, { backgroundColor: colors.surface.canvas }]}>
            {wide ? null : <AdminTopBar />}
            <View style={styles.root}>
                <Tab.Navigator
                    initialRouteName="AdminHomeTab"
                    tabBar={renderAdminTabBar}
                    screenOptions={{
                        headerShown: false,
                        tabBarPosition: wide ? 'left' : 'bottom',
                    }}
                >
                    {adminSections.map(section => (
                        <Tab.Screen
                            key={section.key}
                            name={section.key}
                            getComponent={section.getComponent}
                            options={{ title: section.label, tabBarAccessibilityLabel: section.label }}
                        />
                    ))}
                </Tab.Navigator>
            </View>
        </View>
    )
}

/** Topo do admin no celular: marca e "Sair", visíveis em todas as seções. */
function AdminTopBar() {
    const { colors, space } = useMGTheme()
    const signOut = useAdminSignOut()
    return (
        <View
            testID="admin-top-bar"
            style={[styles.bar, { backgroundColor: colors.surface.canvas, borderBottomColor: colors.border.subtle, paddingHorizontal: space[4], paddingVertical: space[2] }]}
        >
            <View style={[styles.row, { maxWidth: layout.contentMaxWidth, gap: space[2] }]}>
                <View style={styles.brand}><BrandMark /></View>
                <MGButton
                    testID="admin-sign-out"
                    label="Sair"
                    variant="tertiary"
                    size="md"
                    fullWidth={false}
                    iconLeft={<MGIcon name="log-out" size={20} color={colors.action.link} />}
                    onPress={signOut}
                />
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1, minHeight: 0 },
    bar: { borderBottomWidth: StyleSheet.hairlineWidth },
    row: { width: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
    brand: { flex: 1, minWidth: 0 },
})
