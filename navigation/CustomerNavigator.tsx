import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CustomerTabParamList } from './types'
import HomeStackNavigator from './HomeStackNavigator'
import BookingsStackNavigator from './BookingsStackNavigator'
import MessagesStackNavigator from './MessagesStackNavigator'
import { CalendarDays, House, User } from 'lucide-react-native'
import { ProfileStackNavigator } from './ProfileStackNavigator'
import MessageTabIcon from '../components/shared/MessageTabIcon'
import TabIconPill from './TabIconPill'
import { tabBarScreenOptions, tabLabel } from './tabBarOptions'
import { renderAppTabBar } from './AppTabBar'
import { useWideNavigation } from './wideNavigation'

const Tab = createBottomTabNavigator<CustomerTabParamList>()

/** v1.1 (plano 056) + D-NAV-01: Início, Agendamentos, Mensagens e Conta, ícones Lucide de 20. */
export default function CustomerNavigator() {
    const insets = useSafeAreaInsets()
    const wide = useWideNavigation()
    // Quatro abas em 320 pt: rótulo compacto abaixo de 360 para "Agendamentos" não virar "Agendame...".
    const compact = useWindowDimensions().width < 360

    return (
        <Tab.Navigator tabBar={renderAppTabBar} screenOptions={tabBarScreenOptions(insets.bottom, wide)}>
            <Tab.Screen
                name="HomeTab"
                component={HomeStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Início', compact),
                    tabBarAccessibilityLabel: 'Início',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><House color={color} size={20} /></TabIconPill>,
                }}
            />
            <Tab.Screen
                name="BookingsTab"
                component={BookingsStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Agendamentos', compact),
                    tabBarAccessibilityLabel: 'Agendamentos',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><CalendarDays color={color} size={20} /></TabIconPill>,
                }}
            />
            <Tab.Screen
                name="MessagesTab"
                component={MessagesStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Mensagens', compact),
                    tabBarAccessibilityLabel: 'Mensagens',
                    tabBarIcon: ({ color, focused }) => (
                        <TabIconPill focused={focused}>
                            <MessageTabIcon color={color} size={20} />
                        </TabIconPill>
                    ),
                }}
            />
            <Tab.Screen
                name="ProfileTab"
                component={ProfileStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Conta', compact),
                    tabBarAccessibilityLabel: 'Conta',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><User color={color} size={20} /></TabIconPill>,
                }}
            />
        </Tab.Navigator>
    )
}
