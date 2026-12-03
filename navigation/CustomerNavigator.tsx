import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CustomerTabParamList } from './types'
import HomeStackNavigator from './HomeStackNavigator'
import BookingsStackNavigator from './BookingsStackNavigator'
import MessagesStackNavigator from './MessagesStackNavigator'
import { CalendarDays, House } from 'lucide-react-native'
import { ProfileStackNavigator } from './ProfileStackNavigator'
import MessageTabIcon from '../components/shared/MessageTabIcon'
import TabIconPill from './TabIconPill'
import { tabBarScreenOptions, tabLabel } from './tabBarOptions'

const Tab = createBottomTabNavigator<CustomerTabParamList>()

/** v1.1 (plano 056): Início, Agendamentos e Mensagens com ícones Lucide de 20. */
export default function CustomerNavigator() {
    const insets = useSafeAreaInsets()

    return (
        <Tab.Navigator screenOptions={tabBarScreenOptions(insets.bottom)}>
            <Tab.Screen
                name="HomeTab"
                component={HomeStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Início'),
                    tabBarAccessibilityLabel: 'Início',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><House color={color} size={20} /></TabIconPill>,
                }}
            />
            <Tab.Screen
                name="BookingsTab"
                component={BookingsStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Agendamentos'),
                    tabBarAccessibilityLabel: 'Agendamentos',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><CalendarDays color={color} size={20} /></TabIconPill>,
                }}
            />
            <Tab.Screen
                name="MessagesTab"
                component={MessagesStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Mensagens'),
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
                    tabBarButton: () => null,
                    tabBarItemStyle: { display: 'none' },
                }}
            />
        </Tab.Navigator>
    )
}
