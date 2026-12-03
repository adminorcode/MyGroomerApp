import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Text, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Bell, CalendarDays, Wallet, Scissors } from 'lucide-react-native'
import { fonts } from '../constants/theme'
import { tabBarScreenOptions } from './tabBarOptions'
import ProviderBookingsStackNavigator from './ProviderBookingsStackNavigator'
import { ProviderTabParamList } from './types'
import { ProfileStackNavigator } from './ProfileStackNavigator'
import Earnings from '../screens/provider/Earnings'
import ProviderRequestsStackNavigator from './ProviderRequestsStackNavigator'
import ProviderServicesStackNavigator from './ProviderServicesStackNavigator'
import MessagesStackNavigator from './MessagesStackNavigator'
import MessageTabIcon from '../components/shared/MessageTabIcon'
import TabIconPill from './TabIconPill'
import { useState } from 'react'
import { useRegistrationNavigation } from '../store/registrationNavigation'
import { useAuthStore } from '../store/authStore'

const Tab = createBottomTabNavigator<ProviderTabParamList>()

export default function ProviderNavigator() {
    const insets = useSafeAreaInsets()
    const { width } = useWindowDimensions()
    // Cinco abas: com o ellipsis padrão do rótulo, "Solicitações" e "Rendimentos" viram "Solicitaçõ...".
    // O rótulo próprio cabe inteiro (11 pt, 10 pt abaixo de 360 pt) e nunca é cortado.
    // Como nas barras de aba do sistema, o tamanho não cresce com o texto ampliado do aparelho.
    // v1.1 (plano 056): mesma barra do tutor (`tabBarOptions`); o rótulo segue 700 ativo e 600 inativo.
    const tabLabel = (label: string) => ({ color, focused }: { color: string, focused: boolean }) => (
        <Text maxFontSizeMultiplier={1} style={{ color, fontSize: width < 360 ? 10 : 11, lineHeight: 16, fontFamily: focused ? fonts.bold : fonts.semibold, textAlign: 'center' }}>{label}</Text>
    )
    const [initialRoute] = useState<keyof ProviderTabParamList>(() => useRegistrationNavigation.getState().userId === useAuthStore.getState().user?.id ? 'ServicesTab' : 'BookingsTab')

    return (
        <Tab.Navigator
            initialRouteName={initialRoute}
            screenListeners={({ route }) => ({
                tabPress: () => {
                    if (route.name !== 'ServicesTab') useRegistrationNavigation.getState().setUserId(null)
                },
            })}
            screenOptions={tabBarScreenOptions(insets.bottom)}
        >
            <Tab.Screen
                name="BookingsTab"
                component={ProviderBookingsStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Agenda'),
                    tabBarAccessibilityLabel: 'Agenda',
                    tabBarIcon: ({ color, focused }) => (
                        <TabIconPill focused={focused}><CalendarDays color={color} size={20} /></TabIconPill>
                    ),
                }}
            />

            <Tab.Screen
                name="RequestsTab"
                component={ProviderRequestsStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Solicitações'),
                    tabBarAccessibilityLabel: 'Solicitações',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><Bell color={color} size={20} /></TabIconPill>,
                }}
            />

            <Tab.Screen
                name="ServicesTab"
                component={ProviderServicesStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Serviços'),
                    tabBarAccessibilityLabel: 'Serviços',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><Scissors color={color} size={20} /></TabIconPill>,
                }}
            />

            <Tab.Screen
                name="EarningsTab"
                component={Earnings}
                options={{
                    tabBarLabel: tabLabel('Rendimentos'),
                    tabBarAccessibilityLabel: 'Rendimentos',
                    tabBarIcon: ({ color, focused }) => <TabIconPill focused={focused}><Wallet color={color} size={20} /></TabIconPill>,
                }}
            />

            <Tab.Screen
                name="MessagesTab"
                component={MessagesStackNavigator}
                options={{
                    tabBarLabel: tabLabel('Mensagens'),
                    tabBarAccessibilityLabel: 'Mensagens',
                    tabBarIcon: ({ color, focused }) => (
                        <TabIconPill focused={focused}><MessageTabIcon color={color} size={20} /></TabIconPill>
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
