import { createStackNavigator } from '@react-navigation/stack'
import { createNavigationContainerRef, DefaultTheme, NavigationContainer, LinkingOptions } from '@react-navigation/native'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuthStore } from '../store/authStore'
import AuthNavigator from './AuthNavigator'
import ProviderNavigator from './ProviderNavigator'
import CustomerNavigator from './CustomerNavigator'
import AdminNavigator from './AdminNavigator'
import { adminLinkingScreens } from './adminSections'
import ChatScreen from '../screens/customer/ChatScreen'
import * as Linking from 'expo-linking'
import { useSyncUnreadFromConversations, useUnreadMessagesListener } from '../hooks/useUnreadMessages'
import { useMGTheme } from '../design-system/theme/useMGTheme'
import { RootParamList } from './types'
import { APP_LINK_HOST, APP_SCHEME } from '../constants/brand'
import { AuthenticatedChromeContext } from './authenticatedChrome'

export const navigationRef = createNavigationContainerRef<RootParamList>()

const prefix = Linking.createURL('/')

const linking: LinkingOptions<RootParamList> = {
    // O link https do e-mail abre o app pelo App Link; o caminho segue a mesma configuração.
    prefixes: [prefix, `${APP_SCHEME}://`, ...(APP_LINK_HOST ? [`https://${APP_LINK_HOST}`] : [])],
    config: {
        screens: {
            Auth: {
                screens: {
                    Login: 'login',
                    Register: 'register',
                    VerifyEmail: 'verify-email',
                    ResetPassword: 'reset-password',
                    // 070: link do convite de admin (e-mail). O token vai no corpo das chamadas à API.
                    AcceptInvite: 'convite/:token',
                },
            },
            Provider: {
                screens: {
                    RequestsTab: {
                        screens: {
                            ProviderRequestProfile: 'ficha/:bookingId',
                        },
                    },
                    // D-NAV-02: Rendimentos saiu das abas e é tela da pilha da Conta.
                    ProfileTab: {
                        screens: {
                            Earnings: 'rendimentos',
                        },
                    },
                },
            },
            // Épico 060 (061): `/admin` e `/admin/...`. A rota só existe na pilha da conta admin; para tutor,
            // profissional ou visitante a URL cai na pilha do próprio papel (AC-03). Seções: `adminSections`.
            Admin: {
                path: 'admin',
                screens: adminLinkingScreens(),
            },
        },
    },
}

const Stack = createStackNavigator<RootParamList>()

export default function RootNavigator() {
    const { token, user } = useAuthStore()
    const { colors } = useMGTheme()
    const theme = useMGTheme()
    const navigationTheme = {
        ...DefaultTheme,
        colors: {
            ...DefaultTheme.colors,
            primary: colors.action.primary,
            background: colors.surface.canvas,
            card: colors.surface.default,
            text: colors.text.primary,
            border: colors.border.subtle,
            notification: colors.feedback.error,
        },
    }

    useUnreadMessagesListener()
    useSyncUnreadFromConversations()

    // D02: a conta admin vê só a área de admin, sem Chat nem as abas de tutor ou profissional.
    const sessions = user?.role === 'admin' ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Admin" component={AdminNavigator} />
        </Stack.Navigator>
    ) : (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            {user?.role === 'provider' ? (
                <Stack.Screen name="Provider" component={ProviderNavigator} />
            ) : (
                <Stack.Screen name="Customer" component={CustomerNavigator} />
            )}
            <Stack.Screen name="Chat" component={ChatScreen} />
        </Stack.Navigator>
    )

    return (
        <NavigationContainer ref={navigationRef} linking={linking} theme={navigationTheme}>
            {!token ? (
                <Stack.Navigator screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="Auth" component={AuthNavigator} />
                </Stack.Navigator>
            ) : (
                <AuthenticatedChromeContext.Provider value={true}>
                    <View style={{ flex: 1, backgroundColor: theme.colors.surface.canvas }}>
                        {/*
                          D-NAV-03 / parte 1: sem topo global. A barra de marca é das telas raiz das abas
                          (MGScreen brandBar). O inset superior fica aqui, uma vez para toda a área
                          autenticada (abas, pilhas e Chat): nenhuma tela desenha sob o notch nem soma o inset de novo.
                        */}
                        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.colors.surface.canvas }}>
                            {sessions}
                        </SafeAreaView>
                    </View>
                </AuthenticatedChromeContext.Provider>
            )}
        </NavigationContainer>
    )
}
